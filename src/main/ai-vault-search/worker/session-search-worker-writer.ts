import { PARTIAL_FILE_CURSOR } from '../storage/session-search-file-cursor'
import { SessionSearchStore } from '../storage/session-search-store'
import { SessionSearchToolPurge } from '../storage/session-search-tool-purge'
import type { SessionSearchSnapshotRow } from './session-search-worker-protocol'

export type SessionSearchWorkerWriter = {
  store: SessionSearchStore
  toolPurge: SessionSearchToolPurge
  close(): void
}

function closeStoreQuietly(store: SessionSearchStore): void {
  try {
    store.close()
  } catch {
    // Ignore close errors while replacing or unwinding a writer connection.
  }
}

export function closeSessionSearchWorkerWriter(writer: SessionSearchWorkerWriter | null): void {
  writer?.close()
}

export function readSessionSearchWorkerRows(
  target: SessionSearchStore,
  path?: string
): SessionSearchSnapshotRow[] {
  return target.connection
    .prepare(`SELECT f.path, CAST(f.dev AS REAL) AS dev, CAST(f.ino AS REAL) AS ino,
    f.mtime_ms, f.size_bytes, f.state, f.fail_count, f.failed_mtime_ms, f.byte_offset, f.prefix_hash,
    s.agent, s.content_hash, s.content_hash_count FROM files f LEFT JOIN sessions s ON s.id=f.session_row_id
    ${path === undefined ? '' : 'WHERE f.path = ?'}`)
    .all(...(path === undefined ? [] : [path]))
    .map((row) => ({
      path: String(row.path),
      identity:
        typeof row.dev === 'number' && typeof row.ino === 'number'
          ? { dev: row.dev, ino: row.ino }
          : null,
      mtimeMs: Number(row.mtime_ms),
      sizeBytes: row.size_bytes === null ? null : Number(row.size_bytes),
      state: row.state === 'due' ? 'due' : row.state === 'failed' ? 'failed' : 'current',
      failCount: Number(row.fail_count),
      failedMtimeMs: row.failed_mtime_ms === null ? null : Number(row.failed_mtime_ms),
      byteOffset: row.byte_offset === PARTIAL_FILE_CURSOR ? null : Number(row.byte_offset),
      prefixHash: typeof row.prefix_hash === 'string' ? row.prefix_hash : null,
      agent: typeof row.agent === 'string' ? row.agent : null,
      contentHash: {
        hash: typeof row.content_hash === 'string' ? row.content_hash : null,
        count: Number(row.content_hash_count ?? 0)
      }
    }))
}

export function replaceSessionSearchWorkerWriter<T>(args: {
  previous: SessionSearchWorkerWriter | null
  path: string
  cutoff: number | null
  onError: (error: unknown) => never
  onMessagesChanged: (delta: number, store: SessionSearchStore) => void
  initialize: (store: SessionSearchStore) => T
}): { writer: SessionSearchWorkerWriter; initialized: T } {
  closeSessionSearchWorkerWriter(args.previous)
  let closed = false
  const notifyMessages = (delta: number): void => {
    if (!closed) {
      args.onMessagesChanged(delta, store)
    }
  }
  const store = new SessionSearchStore(args.path, args.onError, notifyMessages)
  const close = (): void => {
    if (closed) {
      return
    }
    closed = true
    closeStoreQuietly(store)
  }
  try {
    store.setRetentionCutoffMs(args.cutoff)
    const toolPurge = new SessionSearchToolPurge(
      store.connection,
      () => closed,
      notifyMessages,
      args.onError
    )
    const initialized = args.initialize(store)
    void toolPurge.request()
    return { writer: { store, toolPurge, close }, initialized }
  } catch (error) {
    close()
    throw error
  }
}
