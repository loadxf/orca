import { existsSync } from 'node:fs'
import type SyncDatabase from '../../sqlite/sync-database'
import { openOpenCodeDatabaseReadonly } from '../../ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-open'
import { journalDomainDatabasePath } from '../../native-chat/agent-session-journal/database/journal-host-database'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'
import {
  newestDistinctChatArtifacts,
  readChatArtifactPublish,
  type ChatPublishedArtifact
} from './chat-artifact-publish-result'

/** A chat-published page as a paired client lists it: links and names only. */
export type ChatArtifactListing = {
  url: string
  title: string
  publishedAt: number
  /** The chat that published it; null once the chat is gone from this computer. */
  chat: {
    sessionId: string
    name: string | null
    workspaceId: string
    executionHostId: string
  } | null
}

const MAX_LISTED = 100
// Rowid slices keep each synchronous read short, so a first scan of a large journal yields between slices.
const SCAN_SLICE_ROWS = 1_000
// Rowids are not monotonic (a deleted top row's id is reused), so rows are also matched by identity.
const ROW_IDENTITY = `session_id || char(0) || epoch || char(0) || item_id`
const ARTIFACT_ROWS = `SELECT rowid AS id, ${ROW_IDENTITY} AS ident, session_id, payload_json
  FROM journal_items WHERE rowid > ? AND rowid <= ? AND kind = 'tool-call'
  AND instr(payload_json, '"name":"Artifact"') > 0`

type IndexState = {
  dbPath: string
  /** Every row through this rowid has been read once. */
  scannedThrough: number
  /** The row at `scannedThrough`; if it is gone or replaced, rows were rewound and reused. */
  scannedThroughIdent: string | null
  /** Publish calls still running; their row is rewritten in place when the result lands. */
  pending: Map<number, string>
  found: Map<number, { ident: string; artifact: ChatPublishedArtifact }>
}

let state: IndexState | null = null
let inFlight: Promise<ChatArtifactListing[]> | null = null

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function recordRow(row: Record<string, unknown>, into: IndexState): void {
  const id = Number(row.id)
  const ident = text(row.ident)
  const sessionId = text(row.session_id)
  const payload = text(row.payload_json)
  const read = ident && sessionId && payload ? readChatArtifactPublish(sessionId, payload) : null
  into.pending.delete(id)
  into.found.delete(id)
  if (ident && read?.kind === 'published') {
    into.found.set(id, { ident, artifact: read.artifact })
  } else if (ident && read?.kind === 'pending') {
    into.pending.set(id, ident)
  }
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

function emptyState(dbPath: string): IndexState {
  return {
    dbPath,
    scannedThrough: 0,
    scannedThroughIdent: null,
    pending: new Map(),
    found: new Map()
  }
}

async function catchUp(db: SyncDatabase, dbPath: string): Promise<IndexState> {
  const identOf = db.prepare(`SELECT ${ROW_IDENTITY} AS ident FROM journal_items WHERE rowid = ?`)
  const identAt = (id: number): string | null => text(identOf.get(id)?.ident)
  const latest = Number(db.prepare('SELECT max(rowid) AS id FROM journal_items').get()?.id ?? 0)
  // A different profile, a rebuilt journal or a rewound top of it restarts the index.
  if (
    !state ||
    state.dbPath !== dbPath ||
    latest < state.scannedThrough ||
    // A null mark means its row vanished mid-scan, so later reuse could not be told apart.
    (state.scannedThrough > 0 &&
      (state.scannedThroughIdent === null ||
        identAt(state.scannedThrough) !== state.scannedThroughIdent))
  ) {
    state = emptyState(dbPath)
  }
  const index = state
  // A rewound or deleted chat's rows are gone; their pages leave the list with them.
  for (const [id, entry] of Array.from(index.found)) {
    if (identAt(id) !== entry.ident) {
      index.found.delete(id)
    }
  }
  const byId = db.prepare(`SELECT rowid AS id, ${ROW_IDENTITY} AS ident, session_id, payload_json
    FROM journal_items WHERE rowid = ?`)
  // A copy: re-reading a still-running row re-adds it, which a live Map walk would visit forever.
  for (const [id, ident] of Array.from(index.pending)) {
    const row = byId.get(id)
    if (row && text(row.ident) === ident) {
      recordRow(row, index)
    } else {
      index.pending.delete(id)
    }
  }
  const slice = db.prepare(ARTIFACT_ROWS)
  while (index.scannedThrough < latest) {
    const through = Math.min(latest, index.scannedThrough + SCAN_SLICE_ROWS)
    for (const row of slice.all(index.scannedThrough, through)) {
      recordRow(row, index)
    }
    index.scannedThrough = through
    if (through < latest) {
      await yieldToEventLoop()
    }
  }
  index.scannedThroughIdent = index.scannedThrough > 0 ? identAt(index.scannedThrough) : null
  return index
}

function withChats(db: SyncDatabase, artifacts: ChatPublishedArtifact[]): ChatArtifactListing[] {
  const chatOf = db.prepare(`SELECT json_extract(record_json, '$.conversationName') AS name,
      json_extract(record_json, '$.location.workspaceId') AS workspace_id,
      json_extract(record_json, '$.location.executionHostId') AS host_id
    FROM agent_session_records WHERE session_id = ? AND json_valid(record_json)`)
  const chats = new Map<string, ChatArtifactListing['chat']>()
  return artifacts.map((artifact) => {
    if (!chats.has(artifact.sessionId)) {
      const row = chatOf.get(artifact.sessionId)
      const workspaceId = text(row?.workspace_id)
      const executionHostId = text(row?.host_id)
      chats.set(
        artifact.sessionId,
        workspaceId && executionHostId
          ? { sessionId: artifact.sessionId, name: text(row?.name), workspaceId, executionHostId }
          : null
      )
    }
    return {
      url: artifact.url,
      title: artifact.title,
      publishedAt: artifact.publishedAt,
      chat: chats.get(artifact.sessionId) ?? null
    }
  })
}

async function readListing(dbPath: string): Promise<ChatArtifactListing[]> {
  if (!existsSync(dbPath)) {
    return []
  }
  const db = openOpenCodeDatabaseReadonly(dbPath)
  try {
    const index = await catchUp(db, dbPath)
    return withChats(
      db,
      newestDistinctChatArtifacts(
        Array.from(index.found.values(), (entry) => entry.artifact),
        MAX_LISTED
      )
    )
  } finally {
    db.close()
  }
}

/** Pages this computer's chats published with Claude's Artifact tool, newest first. Reads only
 *  journal rows added or still running since the last call; the first call scans in slices. */
export function listChatPublishedArtifacts(
  dbPath: string = journalDomainDatabasePath(getProfileUserDataPath())
): Promise<ChatArtifactListing[]> {
  inFlight ??= readListing(dbPath).finally(() => {
    inFlight = null
  })
  return inFlight
}
