import { buildAgentList, DEFAULT_AGENT_LIST_VIEW } from '../../agents/agent-list-model'
import { isWorkerAgent, type AgentListInput, type AgentListRow } from '../../agents/agent-list-rows'

// One list per computer, coordinators only: a chat's workers are not chats of their own.
const CHATS_VIEW = { ...DEFAULT_AGENT_LIST_VIEW, groupBy: 'desktop', showWorkers: false } as const

const isWorkerRow = (row: AgentListRow): boolean => isWorkerAgent(row.entry.agent)

/** Every open main chat on every computer, bots' included, the most recently active first; `query` keeps the matches. */
export function recentChatRows(input: AgentListInput, query = ''): AgentListRow[] {
  // A live worker lists on its own while desktop hides child agents, and a search matches workers too.
  return buildAgentList(input, { view: CHATS_VIEW, hostFilter: null, query })
    .sections.flatMap((section) => section.rows)
    .filter((row) => !isWorkerRow(row))
    .sort((a, b) => b.timeAt - a.timeAt)
}
