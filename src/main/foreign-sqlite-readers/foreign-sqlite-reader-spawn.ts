import { access, stat } from 'node:fs/promises'
import type { Worker } from 'node:worker_threads'
import { spawnWorkerThread } from '../worker-threads/worker-thread-spawn'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../worker-threads/worker-thread-entry-path'
import type { CursorDesktopProfileReadResult } from './cursor-profile-result'
import type {
  ChatArtifactIndexRead,
  ChatArtifactIndexState
} from './chat-published-artifacts-result'
import { ForeignSqliteReaderClient } from './foreign-sqlite-reader-client'
import {
  FOREIGN_SQLITE_READER_ENTRY_FILENAME,
  locateForeignSqliteReaderEntry
} from './foreign-sqlite-reader-entry-path'
import type { BinderSessionRow, OpenCodeSessionCursor } from './opencode-binder-sessions-result'
import type { OpenCodeGoStoredCredentialRead } from './opencode-go-credential-result'
import type {
  OpenCodePromptFailureQuery,
  OpenCodePromptFailureResult
} from './opencode-prompt-failure-result'

// Found once, off the main thread: a per-spawn existence check would block every caller's first read.
async function locateWorkerEntry(): Promise<string | null> {
  const layout = currentWorkerEntryLayout(__dirname)
  if (!layout.isPackaged || !layout.resourcesPath) {
    return locateForeignSqliteReaderEntry(layout.moduleDir)
  }
  const packaged = resolveWorkerThreadEntryPath(layout, FOREIGN_SQLITE_READER_ENTRY_FILENAME)
  return access(packaged).then(
    () => packaged,
    () => null
  )
}

let sharedClient: Promise<ForeignSqliteReaderClient> | null = null

function getSharedClient(): Promise<ForeignSqliteReaderClient> {
  sharedClient ??= locateWorkerEntry().then((workerPath) => {
    if (!workerPath) {
      // Not cached, so a later call finds the entry once a rebuild restores it.
      sharedClient = null
    }
    return new ForeignSqliteReaderClient({
      workerFactory: (): Worker => {
        if (!workerPath) {
          throw new Error('Foreign SQLite reader entry not found.')
        }
        return spawnWorkerThread(workerPath, { name: 'orca-foreign-sqlite-reader' })
      }
    })
  })
  return sharedClient
}

const lastCursorProfileByPath = new Map<
  string,
  { stamp: string; result: Extract<CursorDesktopProfileReadResult, { status: 'ok' }> }
>()
const lastEmptyOpenCodeBinderStampByPath = new Map<string, string>()
// A write landing in the same coarse mtime tick as the stat (WAL reset rewriting in
// place at the same size, journal-mode page overwrites, FAT's 2s resolution, or
// ino === 0 platforms) can leave an identical stamp, so a stamp is only trusted once
// every file has been quiet for longer than the coarsest timestamp granularity.
const STAMP_SETTLE_MS = 3_000

type StatStamp = { token: string; newestMs: number } | 'missing' | null
type SqliteTripletStamp =
  | { missing: true }
  | { missing: false; token: string | null; settled: boolean }

async function statStamp(path: string): Promise<StatStamp> {
  try {
    const info = await stat(path)
    return {
      token: `${info.ino}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`,
      newestMs: Math.max(info.mtimeMs, info.ctimeMs)
    }
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error.code === 'ENOENT' || error.code === 'ENOTDIR')
    ) {
      return 'missing'
    }
    return null
  }
}

async function readSqliteTripletStamp(dbPath: string): Promise<SqliteTripletStamp> {
  const settledBeforeMs = Date.now() - STAMP_SETTLE_MS
  const dbStamp = await statStamp(dbPath)
  if (dbStamp === 'missing') {
    return { missing: true }
  }
  if (dbStamp === null) {
    return { missing: false, token: null, settled: false }
  }
  const [walStamp, journalStamp] = await Promise.all([
    statStamp(`${dbPath}-wal`),
    statStamp(`${dbPath}-journal`)
  ])
  if (walStamp === null || journalStamp === null) {
    return { missing: false, token: null, settled: false }
  }
  const stamps = [dbStamp, walStamp, journalStamp]
  const tokens = stamps.map((entry) => (entry === 'missing' ? 'missing' : entry.token))
  return {
    missing: false,
    token: tokens.join('|'),
    settled: stamps.every((entry) => entry === 'missing' || entry.newestMs < settledBeforeMs)
  }
}

export async function readCursorDesktopProfile(
  dbPath: string
): Promise<CursorDesktopProfileReadResult> {
  // Skip absent or unchanged Cursor DBs before waking a worker on every rate-limit poll.
  const triplet = await readSqliteTripletStamp(dbPath)
  if (triplet.missing) {
    lastCursorProfileByPath.delete(dbPath)
    return { status: 'missing' }
  }
  if (triplet.token !== null) {
    const cached = lastCursorProfileByPath.get(dbPath)
    if (cached && cached.stamp === triplet.token) {
      return cached.result
    }
  }
  const result = await (await getSharedClient()).readCursorProfile(dbPath)
  if (result.status === 'ok' && triplet.token !== null && triplet.settled) {
    lastCursorProfileByPath.set(dbPath, { stamp: triplet.token, result })
  } else {
    lastCursorProfileByPath.delete(dbPath)
  }
  return result
}

/** One agent-session journal read in the reader worker; null when the worker cannot answer. */
export async function readChatPublishedArtifactsInWorker(
  dbPath: string,
  state: ChatArtifactIndexState | null
): Promise<ChatArtifactIndexRead | null> {
  return (await getSharedClient()).readChatPublishedArtifacts(dbPath, state)
}

/** OpenCode writes this database during every session, so a stat stamp would rarely skip the worker. */
export async function readOpenCodeGoCredential(
  dbPath: string
): Promise<OpenCodeGoStoredCredentialRead> {
  return (await getSharedClient()).readOpenCodeGoCredential(dbPath)
}

export async function readOpenCodePromptFailure(
  query: OpenCodePromptFailureQuery
): Promise<OpenCodePromptFailureResult> {
  return (await getSharedClient()).readOpenCodePromptFailure(query)
}

/** Return oldest-first rows after cursor; unreadable or unavailable readers answer []. */
export async function readOpenCodeBinderSessions(
  dbPath: string,
  cursor: OpenCodeSessionCursor
): Promise<BinderSessionRow[]> {
  // Skip absent or unchanged stores before waking a worker on every binder poll.
  const triplet = await readSqliteTripletStamp(dbPath)
  if (triplet.missing) {
    lastEmptyOpenCodeBinderStampByPath.delete(dbPath)
    return []
  }
  const stamp = triplet.token !== null ? `${triplet.token}|${cursor.ms}|${cursor.id}` : null
  if (stamp !== null && lastEmptyOpenCodeBinderStampByPath.get(dbPath) === stamp) {
    return []
  }
  const result = await (
    await getSharedClient()
  ).readOpenCodeBinderSessionsWithStatus(dbPath, cursor)
  if (result.ok && result.value.length === 0 && stamp !== null && triplet.settled) {
    lastEmptyOpenCodeBinderStampByPath.set(dbPath, stamp)
  } else {
    lastEmptyOpenCodeBinderStampByPath.delete(dbPath)
  }
  return result.value
}
