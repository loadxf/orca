import { buildAgentList, DEFAULT_AGENT_LIST_VIEW } from '../../agents/agent-list-model'
import {
  listedAgentVerdict,
  type AgentListInput,
  type AgentListRow
} from '../../agents/agent-list-rows'

// One list per computer, coordinators only: a chat's workers are not chats of their own.
const CHATS_VIEW = { ...DEFAULT_AGENT_LIST_VIEW, groupBy: 'desktop', showWorkers: false } as const

/**
 * A worker or child agent: the host's worker record says so, or (for hosts without it, and terminal
 * workers) it nests under a coordinator, even one no longer listed, or is named from its dispatch
 * (only a dispatched worker has a task title or display name).
 */
function isWorkerRow(row: AgentListRow): boolean {
  const { agent } = row.entry
  return (
    agent.worker === true ||
    Boolean(agent.parentPaneKey) ||
    Boolean(listedAgentVerdict(agent)?.childOf) ||
    Boolean(agent.taskTitle) ||
    Boolean(agent.displayName)
  )
}

/** Every open main chat on every computer, bots' included, the most recently active first; `query` keeps the matches. */
export function recentChatRows(input: AgentListInput, query = ''): AgentListRow[] {
  // A live worker lists on its own while desktop hides child agents, and a search matches workers too.
  return buildAgentList(input, { view: CHATS_VIEW, hostFilter: null, query })
    .sections.flatMap((section) => section.rows)
    .filter((row) => !isWorkerRow(row))
    .sort((a, b) => b.timeAt - a.timeAt)
}
