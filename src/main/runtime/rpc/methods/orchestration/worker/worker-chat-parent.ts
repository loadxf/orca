import type { DispatchContextRow, RunRow } from '../../../../orchestration/db/orchestration-records'
import type { StructuredWorkerIdentity } from '../../../../orchestration/terminal-authority/structured-sessions/structured-worker-identity'
import { currentRunCoordinatorOrcaSessionId } from '../../../../orchestration/db/runs/run-coordinator-orca-session'
import {
  formatOrcaSessionAddress,
  type OrcaSessionId
} from '../../../../../../shared/agent-session/identity/orca-session-address'
import type { WorkerChatParent } from '../../../../../../shared/orchestration/workers/worker-auto-close'

/** A worker of a worker of … ; deeper chains are not followed. */
const MAX_CREATOR_HOPS = 8

type ParentDispatch = Pick<
  DispatchContextRow,
  | 'run_id'
  | 'creator_dispatch_id'
  | 'creator_orca_session_id'
  | 'creator_handle'
  | 'creator_pane_key'
  | 'assignee_orca_session_id'
  | 'assignee_handle'
>

export type WorkerChatParentReads = {
  getLatestDispatchForTerminal(handle: string, paneKey?: string): ParentDispatch | undefined
  getDispatchContextById(id: string): ParentDispatch | undefined
  getRun(
    id: string
  ):
    | Pick<
        RunRow,
        | 'coordinator_handle'
        | 'coordinator_pane_key'
        | 'coordinator_orca_session_id'
        | 'coordinator_orca_session_id_generation'
        | 'consumer_generation'
      >
    | undefined
}

const chatParty = (session: OrcaSessionId): WorkerChatParent => ({
  address: formatOrcaSessionAddress(session),
  terminalHandle: null,
  orcaSessionId: session
})

/**
 * Who a person messages to direct this worker: the creator of its newest Dispatch, followed up past
 * workers that started workers to the first chat or terminal agent nobody dispatched (a worker's own
 * chat takes no typing), else that Run's coordinator. A terminal is named by the handle its pane has
 * now, as a restart reissues handles. Null when no other party started it.
 */
export function workerChatParent(
  db: WorkerChatParentReads,
  identity: Pick<StructuredWorkerIdentity, 'handle' | 'paneKey'>,
  liveHandle: (paneKey: string) => string | null
): WorkerChatParent | null {
  let dispatch = db.getLatestDispatchForTerminal(identity.handle, identity.paneKey)
  if (!dispatch) {
    return null
  }
  for (let hop = 0; hop < MAX_CREATOR_HOPS && dispatch.creator_dispatch_id; hop += 1) {
    const creator = db.getDispatchContextById(dispatch.creator_dispatch_id)
    if (!creator) {
      break
    }
    dispatch = creator
  }
  const terminal = (handle: string | null, paneKey: string | null): WorkerChatParent | null => {
    const live = (paneKey ? liveHandle(paneKey) : null) ?? handle
    return live && live !== dispatch?.assignee_handle
      ? { address: live, terminalHandle: live, orcaSessionId: null }
      : null
  }
  const self = dispatch.assignee_orca_session_id
  const creatorSession = dispatch.creator_orca_session_id
  if (creatorSession) {
    if (creatorSession !== self) {
      return chatParty(creatorSession)
    }
  } else {
    const creator = terminal(dispatch.creator_handle, dispatch.creator_pane_key)
    if (creator) {
      return creator
    }
  }
  const run = db.getRun(dispatch.run_id)
  if (!run) {
    return null
  }
  const coordinatorSession = currentRunCoordinatorOrcaSessionId(run)
  if (coordinatorSession) {
    return coordinatorSession === self ? null : chatParty(coordinatorSession)
  }
  return terminal(run.coordinator_handle, run.coordinator_pane_key)
}
