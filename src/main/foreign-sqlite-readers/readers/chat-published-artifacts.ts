import { existsSync } from 'node:fs'
import type SyncDatabase from '../../sqlite/sync-database'
import { openOpenCodeDatabaseReadonly } from '../../ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-open'
import {
  newestDistinctChatArtifacts,
  readChatArtifactPublish
} from '../../artifacts/chat-artifacts/chat-artifact-publish-result'
import type {
  ChatArtifactIndexRead,
  ChatArtifactIndexState,
  ChatArtifactListing
} from '../chat-published-artifacts-result'

const MAX_LISTED = 100
const ROW_IDENTITY = `session_id || char(0) || epoch || char(0) || item_id`
const ARTIFACT_ROWS = `SELECT rowid AS id, ${ROW_IDENTITY} AS ident, session_id, payload_json
  FROM journal_items WHERE rowid > ? AND rowid <= ? AND kind = 'tool-call'
  AND instr(payload_json, '"name":"Artifact"') > 0`

type Index = {
  scannedThrough: number
  scannedThroughIdent: string | null
  pending: Map<number, string>
  found: Map<number, ChatArtifactIndexState['found'][number]>
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function recordRow(row: Record<string, unknown>, index: Index): void {
  const id = Number(row.id)
  const ident = text(row.ident)
  const sessionId = text(row.session_id)
  const payload = text(row.payload_json)
  const read = ident && sessionId && payload ? readChatArtifactPublish(sessionId, payload) : null
  index.pending.delete(id)
  index.found.delete(id)
  if (ident && read?.kind === 'published') {
    index.found.set(id, { id, ident, artifact: read.artifact })
  } else if (ident && read?.kind === 'pending') {
    index.pending.set(id, ident)
  }
}

function emptyIndex(): Index {
  return { scannedThrough: 0, scannedThroughIdent: null, pending: new Map(), found: new Map() }
}

function fromState(state: ChatArtifactIndexState | null, dbPath: string): Index {
  if (!state || state.dbPath !== dbPath) {
    return emptyIndex()
  }
  return {
    scannedThrough: state.scannedThrough,
    scannedThroughIdent: state.scannedThroughIdent,
    pending: new Map(state.pending.map((row) => [row.id, row.ident])),
    found: new Map(state.found.map((row) => [row.id, row]))
  }
}

function catchUp(db: SyncDatabase, previous: Index): Index {
  const identOf = db.prepare(`SELECT ${ROW_IDENTITY} AS ident FROM journal_items WHERE rowid = ?`)
  const identAt = (id: number): string | null => text(identOf.get(id)?.ident)
  const latest = Number(db.prepare('SELECT max(rowid) AS id FROM journal_items').get()?.id ?? 0)
  // A rebuilt journal or a rewound top of it restarts the index; a null mark means its row vanished.
  const index =
    latest < previous.scannedThrough ||
    (previous.scannedThrough > 0 &&
      (previous.scannedThroughIdent === null ||
        identAt(previous.scannedThrough) !== previous.scannedThroughIdent))
      ? emptyIndex()
      : previous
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
  // Only rows added since the last read; the first read scans the whole journal in this worker.
  for (const row of db.prepare(ARTIFACT_ROWS).all(index.scannedThrough, latest)) {
    recordRow(row, index)
  }
  index.scannedThrough = Math.max(index.scannedThrough, latest)
  index.scannedThroughIdent = index.scannedThrough > 0 ? identAt(index.scannedThrough) : null
  return index
}

function withChats(
  db: SyncDatabase,
  artifacts: ReturnType<typeof newestDistinctChatArtifacts>
): ChatArtifactListing[] {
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

/** Pages this computer's chats published with Claude's Artifact tool, newest first, read from the
 *  agent-session journal; only rows added or still running since `state` are read again. */
export function readChatPublishedArtifacts(
  dbPath: string,
  state: ChatArtifactIndexState | null
): ChatArtifactIndexRead {
  if (!existsSync(dbPath)) {
    return {
      state: { dbPath, scannedThrough: 0, scannedThroughIdent: null, pending: [], found: [] },
      listing: []
    }
  }
  const db = openOpenCodeDatabaseReadonly(dbPath)
  try {
    const index = catchUp(db, fromState(state, dbPath))
    const found = Array.from(index.found.values())
    return {
      state: {
        dbPath,
        scannedThrough: index.scannedThrough,
        scannedThroughIdent: index.scannedThroughIdent,
        pending: Array.from(index.pending, ([id, ident]) => ({ id, ident })),
        found
      },
      listing: withChats(
        db,
        newestDistinctChatArtifacts(
          found.map((entry) => entry.artifact),
          MAX_LISTED
        )
      )
    }
  } finally {
    db.close()
  }
}
