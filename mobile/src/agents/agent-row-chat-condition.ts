import { agentListStatusWithLiveChildren } from '../../../src/shared/agent-status/presentation/agent-list-status'
import {
  chatConditionWithChildWork,
  classifyAgentDotCondition,
  type ChatConditionStatus
} from '../../../src/shared/fork-bots/chat-condition-status'
import {
  agentRowsChildWork,
  listedChildWork,
  mergeChatChildWork
} from '../../../src/shared/fork-bots/chat-child-work'
import type { RuntimeWorktreeAgentRow } from '../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import { agentDotState } from '../worktree/agent-lineage/agent-row-display'
import { listedAgentVerdict } from './agent-list-rows'

/** One chat's condition among its workspace's agent rows: the desktop's verdict when it gave one,
 *  else its own decayed state, with the rows nested under it still working or waiting on you. */
export function agentRowChatCondition(
  agent: RuntimeWorktreeAgentRow,
  rows: readonly RuntimeWorktreeAgentRow[],
  now: number
): ChatConditionStatus | null {
  const state = (row: RuntimeWorktreeAgentRow) =>
    listedAgentVerdict(row)?.status ?? agentDotState(row, now)
  const children = rows.filter(
    (row) =>
      row.paneKey !== agent.paneKey &&
      (listedAgentVerdict(row)?.childOf ?? row.parentPaneKey) === agent.paneKey
  )
  const childWork = mergeChatChildWork(
    agentRowsChildWork(children.map(state)),
    listedChildWork(listedAgentVerdict(agent))
  )
  return chatConditionWithChildWork(
    classifyAgentDotCondition(agentListStatusWithLiveChildren(state(agent), childWork !== null)),
    childWork
  )
}
