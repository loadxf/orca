import type { BotRowStatus } from '../../../src/shared/bots/bot-row-status'
import type { ChatConditionStatus } from '../../../src/shared/fork-bots/chat-condition-status'
import { agentRowChatCondition } from '../agents/agent-row-chat-condition'
import type { RuntimeWorktreeAgentRow } from '../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import { agentRowTimeAt } from '../worktree/agent-lineage/agent-row-display'

/** The state a bot row says on its right: asking or working now, else how its latest chat ended,
 *  else Done. A paused or unread-state-less row (a down host's, a kept copy's) says nothing. */
export function mobileBotRowCondition(input: {
  dot: BotRowStatus | null
  paused: boolean
  /** The row's Needs you count, which already counts its asks, workers and items. */
  needsYou: number
  /** Its home's agent rows: its Home Chat and side chats. */
  agents: readonly RuntimeWorktreeAgentRow[]
  /** Its workers' workspaces still working, as its computer's Bots list counts them. */
  workersWorking?: number
  now: number
}): ChatConditionStatus | null {
  if (input.paused || input.dot === null) {
    return null
  }
  if (input.needsYou > 0 || input.dot === 'permission') {
    return 'needs-you'
  }
  // A bot whose workers still run is working, never done.
  if (input.dot === 'working' || (input.workersWorking ?? 0) > 0) {
    return 'working'
  }
  let latest: RuntimeWorktreeAgentRow | null = null
  for (const agent of input.agents) {
    if (!latest || agentRowTimeAt(agent) > agentRowTimeAt(latest)) {
      latest = agent
    }
  }
  // A quiet bot with no open chat to read from has nothing running or waiting: it is done.
  if (!latest) {
    return 'done'
  }
  // The desktop's verdict wins over the phone's clock, as the Agents list reads it; its workers count.
  return agentRowChatCondition(latest, input.agents, input.now)
}

/** How many threads the desktop holds unread among agent rows: a bot home's chats, a workspace's agents. */
export function unreadAgentThreadCount(agents: readonly RuntimeWorktreeAgentRow[]): number {
  return agents.filter((agent) => agent.activity?.unread === true).length
}
