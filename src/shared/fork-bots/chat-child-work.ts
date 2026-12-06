import { agentChildWorkLiveness } from '../agent-status/child-work/agent-status-child-work-liveness'
import {
  agentListStatusWithLiveChildren,
  type AgentListStatus
} from '../agent-status/presentation/agent-list-status'
import type { StructuredSessionBackgroundTasksView } from '../agent-session/view/structured-session-background-tasks-view'
import type { WorkerDockEntry } from '../orchestration/dock/worker-dock'
import { classifyAgentDotCondition, type ChatChildWork } from './chat-condition-status'

/** Needs You outranks Working, as in every chat condition. */
export function mergeChatChildWork(...parts: readonly ChatChildWork[]): ChatChildWork {
  return parts.includes('needs-you') ? 'needs-you' : parts.includes('working') ? 'working' : null
}

/** The chat's own subagents and background work, as its "N agents" strip lists them. A roster the
 *  stream no longer backs proves nothing still runs, so it counts only while `live`. */
export function backgroundTasksChildWork(
  view: Pick<StructuredSessionBackgroundTasksView, 'show' | 'children' | 'incomplete'> | null,
  live: boolean
): ChatChildWork {
  if (!live || !view?.show) {
    return null
  }
  if (!view.children) {
    return 'working'
  }
  const liveness = agentChildWorkLiveness(view.children)
  if (liveness === 'waiting') {
    return 'needs-you'
  }
  return liveness !== null || view.incomplete ? 'working' : null
}

// A worker waiting on its coordinator ('coordinator', 'waiting') is still a live child of the chat.
const DOCK_LIVE = new Set<WorkerDockEntry['state']>([
  'starting',
  'running',
  'saving',
  'stopping',
  'waiting',
  'coordinator'
])

/** The workers a coordinator chat dispatched, by their dock lifecycle (failed and idle ones are
 *  settled), and whether one of them holds an open approval, which the host's dock never carries. */
export function workerDockChildWork(
  states: Iterable<WorkerDockEntry['state']>,
  hasOpenApproval = false
): ChatChildWork {
  if (hasOpenApproval) {
    return 'needs-you'
  }
  let working = false
  for (const state of states) {
    if (state === 'needs-you') {
      return 'needs-you'
    }
    working ||= DOCK_LIVE.has(state)
  }
  return working ? 'working' : null
}

/** Child agent rows nested under a chat (its workers in an agent list), by their decayed status. */
export function agentRowsChildWork(states: Iterable<AgentListStatus>): ChatChildWork {
  let working = false
  for (const state of states) {
    const condition = classifyAgentDotCondition(state)
    if (condition === 'needs-you') {
      return 'needs-you'
    }
    working ||= condition === 'working'
  }
  return working ? 'working' : null
}

/** What a row's mark and words show: a child waiting on you as the row's own question, and a live
 *  child keeping a finished row working. Counts keep the row's own status, so none is counted twice. */
export function agentListStatusShown(
  status: AgentListStatus,
  childWork: ChatChildWork
): AgentListStatus {
  return childWork === 'needs-you'
    ? 'permission'
    : agentListStatusWithLiveChildren(status, childWork !== null)
}

/** The desktop list's word that one of a row's workers, in any workspace, waits on you. */
export function listedChildWork(verdict: { childNeedsYou?: true } | undefined): ChatChildWork {
  return verdict?.childNeedsYou ? 'needs-you' : null
}
