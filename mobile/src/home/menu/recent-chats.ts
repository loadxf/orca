import { buildAgentList, DEFAULT_AGENT_LIST_VIEW } from '../../agents/agent-list-model'
import type { AgentListInput, AgentListRow } from '../../agents/agent-list-rows'

// One list per computer, coordinators only: a chat's workers are not chats of their own.
const CHATS_VIEW = { ...DEFAULT_AGENT_LIST_VIEW, groupBy: 'desktop', showWorkers: false } as const

/** Every open chat on every computer, bots' included, the most recently active first; `query` keeps the matches. */
export function recentChatRows(input: AgentListInput, query = ''): AgentListRow[] {
  return buildAgentList(input, { view: CHATS_VIEW, hostFilter: null, query })
    .sections.flatMap((section) => section.rows)
    .sort((a, b) => b.timeAt - a.timeAt)
}
