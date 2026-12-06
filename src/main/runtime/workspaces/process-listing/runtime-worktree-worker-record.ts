import type { OrchestrationDb } from '../../orchestration/db/orchestration-db'
import type { WorkerTerminalResourceRow } from '../../orchestration/terminal-authority/release/worker-terminal-ownership'
import type { RuntimeWorktreeAgentSource } from './runtime-worktree-agent-source'
import { readStructuredWorkerIdentityForSession } from '../../orchestration/terminal-authority/structured-sessions/structured-worker-identity-read'

export type WorkerRecords = {
  chat: (sessionId: string) => boolean
  terminal: (
    source: Pick<RuntimeWorktreeAgentSource, 'terminalHandle' | 'paneKey' | 'ptyId'>
  ) => boolean
}

/**
 * A terminal Orca minted as a worker and still holds as one, running the process it minted. A user's
 * own terminal handed a Dispatch is `external`, and a new process in a settled worker's pane is user
 * work (`identity_unproven`); neither is a worker's.
 */
function isWorkerOwnedTerminal(
  resource: Pick<
    WorkerTerminalResourceRow,
    'ownership_state' | 'release_state' | 'retained_reason' | 'process_incarnation'
  >,
  ptyId: string | undefined
): boolean {
  return (
    resource.ownership_state === 'owned' &&
    resource.release_state !== 'released' &&
    !(resource.release_state === 'retained' && resource.retained_reason === 'identity_unproven') &&
    (ptyId === undefined || resource.process_incarnation?.startsWith(`${ptyId}:`) === true)
  )
}

/** Which agent rows the orchestration DB records as workers, read-only: a listing must never
 *  register a released worker again. `db` is null when this profile has no orchestration DB. */
export function workerRecordReader(db: OrchestrationDb | null): WorkerRecords {
  const dispatched = db?.hasAnyDispatchContexts() === true
  return {
    chat: (sessionId) => {
      try {
        return readStructuredWorkerIdentityForSession(sessionId, db) !== null
      } catch {
        return false
      }
    },
    terminal: (source) => {
      if (!db || !dispatched) {
        return false
      }
      try {
        const resource =
          (source.terminalHandle
            ? db.getWorkerTerminalResourceByHandle(source.terminalHandle)
            : undefined) ?? db.getWorkerTerminalResourceByPaneKey(source.paneKey)
        return resource !== undefined && isWorkerOwnedTerminal(resource, source.ptyId)
      } catch {
        return false
      }
    }
  }
}
