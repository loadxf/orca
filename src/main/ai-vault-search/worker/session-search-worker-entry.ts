import { readIndexGeneration } from '../storage/session-search-index-generation'
import { parentPort } from 'node:worker_threads'
import { withSpan, setActiveSink } from '../../observability/tracer'
import type { SessionSearchStore } from '../storage/session-search-store'
import type { SessionSearchStateCounts } from '../storage/session-search-store-types'
import {
  replaceSessionSearchWorkerReader,
  type SessionSearchWorkerReader
} from './session-search-worker-reader'
import {
  closeSessionSearchWorkerWriter,
  readSessionSearchWorkerRows,
  replaceSessionSearchWorkerWriter,
  type SessionSearchWorkerWriter
} from './session-search-worker-writer'
import type { SessionSearchFileWrite } from '../storage/session-search-index-writer'
import type { TranscriptSessionIdentity } from '../../ai-vault/transcripts/session-transcript-consumers'
import type * as Protocol from './session-search-worker-protocol'
import { SqliteIdleShrinkTimer } from '../../sqlite/row-cache/sqlite-idle-shrink-timer'
import { installWorkerSendLedger } from '../../worker-threads/worker-send-ledger'

installWorkerSendLedger('orca-session-search')

setActiveSink({
  push: (trace) => parentPort?.postMessage({ id: 0, trace }),
  flush() {},
  close() {}
})

let activeWriter: SessionSearchWorkerWriter | null = null
let activeReader: SessionSearchWorkerReader | null = null
let dataVersion: unknown
const emptyCounts = (): SessionSearchStateCounts => ({
  current: 0,
  due: 0,
  failed: 0,
  messages: 0,
  sessionsByAgent: {}
})
let counts: SessionSearchStateCounts = emptyCounts()
const files = new Map<string, Protocol.SessionSearchSnapshotRow>()
const writes = new Map<
  number,
  { write: SessionSearchFileWrite; ref: { identity: TranscriptSessionIdentity | null } }
>()
const handlePaths = new Map<number, string>()

function resetWriterState(): void {
  for (const { write } of writes.values()) {
    write.discard()
  }
  writes.clear()
  handlePaths.clear()
  files.clear()
  dataVersion = undefined
  counts = emptyCounts()
}

function discardWrite(handle: number): void {
  writes.get(handle)?.write.discard()
  writes.delete(handle)
  handlePaths.delete(handle)
}

function snapshot(target: SessionSearchStore): Protocol.SessionSearchSnapshotRow[] {
  const db = target.connection
  const observed = db.pragma('data_version', { simple: true })
  db.exec('BEGIN')
  try {
    const snapshot = readSessionSearchWorkerRows(target)
    counts = target.stateCounts()
    db.exec('COMMIT')
    files.clear()
    for (const row of snapshot) {
      files.set(row.path, row)
    }
    dataVersion = observed
    return snapshot
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
function delta(target: SessionSearchStore, path: string) {
  const previous = files.get(path)
  const row = readSessionSearchWorkerRows(target, path)[0] ?? null
  if (previous) {
    counts[previous.state]--
    if (previous.agent) {
      counts.sessionsByAgent[previous.agent]--
    }
  }
  if (row) {
    counts[row.state]++
    if (row.agent) {
      counts.sessionsByAgent[row.agent] = (counts.sessionsByAgent[row.agent] ?? 0) + 1
    }
    files.set(path, row)
  } else {
    files.delete(path)
  }
  for (const agent of Object.keys(counts.sessionsByAgent)) {
    if (!counts.sessionsByAgent[agent]) {
      delete counts.sessionsByAgent[agent]
    }
  }
  return { path, row }
}
async function execute({
  id,
  command: c
}: Protocol.SearchWorkerRequest): Promise<Protocol.SearchWorkerResponse> {
  if (c.op === 'open') {
    if (c.reader) {
      const previous = activeReader
      activeReader = null
      activeReader = replaceSessionSearchWorkerReader(previous, c.path, c.cutoff)
      return { id }
    }
    const previous = activeWriter
    activeWriter = null
    resetWriterState()
    try {
      const { writer, initialized } = replaceSessionSearchWorkerWriter({
        previous,
        path: c.path,
        cutoff: c.cutoff,
        onError: (error): never => {
          throw error
        },
        onMessagesChanged: (n, target) => {
          counts.messages += n
          parentPort?.postMessage({
            id: 0,
            counts,
            generation: readIndexGeneration(target.connection)
          })
        },
        initialize: (target) => ({
          snapshot: snapshot(target),
          generation: readIndexGeneration(target.connection)
        })
      })
      activeWriter = writer
      return { id, snapshot: initialized.snapshot, counts, generation: initialized.generation }
    } catch (error) {
      resetWriterState()
      throw error
    }
  }
  if (c.op === 'query') {
    if (!activeReader) {
      throw new Error('Search reader is not open')
    }
    const { service } = activeReader
    return {
      id,
      result: await withSpan('aiVault.search.query', () => service.search(c.request, c.scope))
    }
  }
  if (!activeWriter) {
    throw new Error('Search writer is not open')
  }
  const { store, toolPurge } = activeWriter
  let reset: Protocol.SessionSearchSnapshotRow[] | undefined
  // Why: SQLite data_version changes only for foreign commits, including legacy writers' generation bumps.
  if (dataVersion !== store.connection.pragma('data_version', { simple: true })) {
    for (const { write } of writes.values()) {
      write.discard()
    }
    writes.clear()
    handlePaths.clear()
    reset = snapshot(store)
    void toolPurge.request()
  }
  let path: string | undefined
  let accepted = true
  switch (c.op) {
    case 'begin': {
      handlePaths.set(c.handle, c.candidate.file.path)
      const ref: { identity: TranscriptSessionIdentity | null } = { identity: null }
      const write = store.beginWrite(c.candidate, c.mode, c.offset, () => ref.identity)
      if (write) {
        writes.set(c.handle, { write, ref })
      }
      accepted = write !== null
      break
    }
    case 'batch': {
      const entry = writes.get(c.handle)
      accepted = !!entry
      if (entry) {
        entry.ref.identity = c.identity
        entry.write.addPrepared!(c.rows, c.hash)
      }
      break
    }
    case 'finish': {
      const entry = writes.get(c.handle)
      entry?.write.addPrepared!([], c.hash)
      accepted = !!entry && entry.write.commit(c.outcome)
      writes.delete(c.handle)
      if (accepted) {
        const path = handlePaths.get(c.handle)
        if (path) {
          store.setFileState(path, 'current')
        }
      }
      break
    }
    case 'discard':
      discardWrite(c.handle)
      break
    case 'state':
      store.setFileState(c.path, c.state, c.mtime)
      path = c.path
      break
    case 'remove':
      store.removeFile(c.path)
      path = c.path
      break
    case 'purge': {
      store.setRetentionCutoffMs(c.cutoff)
      const before = [...files.keys()]
      await withSpan('aiVault.search.retentionPurge', () => store.purgeOlderThan(c.cutoff))
      const remaining = new Map(readSessionSearchWorkerRows(store).map((row) => [row.path, row]))
      const deltas = before.filter((p) => !remaining.has(p)).map((p) => delta(store, p))
      return {
        id,
        snapshot: reset,
        deltas,
        counts,
        generation: readIndexGeneration(store.connection)
      }
    }
    case 'sync':
      break
  }
  if (c.op === 'batch' || c.op === 'finish') {
    // A named chunk can commit before EOF; publish its partial cursor immediately.
    path = handlePaths.get(c.handle)
  }
  if (c.op === 'begin') {
    handlePaths.set(c.handle, c.candidate.file.path)
  }
  if (c.op === 'finish' || c.op === 'discard') {
    handlePaths.delete(c.handle)
  }
  return {
    id,
    accepted,
    snapshot: reset,
    deltas: path ? [delta(store, path)] : undefined,
    counts,
    generation: readIndexGeneration(store.connection)
  }
}
const idleShrink = new SqliteIdleShrinkTimer()
let pendingCount = 0
let lane = Promise.resolve()
parentPort?.on('close', () => {
  idleShrink.clear()
  closeSessionSearchWorkerWriter(activeWriter)
  activeWriter = null
})
parentPort?.on('message', (request: Protocol.SearchWorkerRequest) => {
  pendingCount += 1
  idleShrink.clear()
  lane = lane.then(async () => {
    try {
      parentPort?.postMessage(await execute(request))
    } catch (error) {
      const command = request.command
      if ('handle' in command) {
        discardWrite(command.handle)
      }
      parentPort?.postMessage({
        id: request.id,
        accepted: false,
        failure:
          command.op === 'begin' || command.op === 'batch' || command.op === 'finish'
            ? 'write'
            : undefined,
        error: error instanceof Error ? error.message : 'Session search failed'
      })
    } finally {
      pendingCount -= 1
      if (pendingCount === 0) {
        idleShrink.schedule(() =>
          pendingCount === 0 && writes.size === 0
            ? (activeReader?.reader ?? activeWriter?.store.connection ?? null)
            : null
        )
      }
    }
  })
})
