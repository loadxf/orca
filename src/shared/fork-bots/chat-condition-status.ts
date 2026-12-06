import type { AgentDotState } from '../agent-dot-state'
import type { AgentJournalRenderItem } from '../agent-session/journal/agent-session-journal-types'
import { isRootAgentJournalItem } from '../agent-session/journal/agent-session-journal-producer'
import {
  readAgentJournalTurn,
  readAgentJournalTurnOutcome
} from '../agent-session/lifecycle/records/agent-session-turn-record'
import { agentTurnVerdict } from '../agent-status/lifecycle/agent-turn-outcome'
import type { BotChatTreeChat, BotChatTreeWorker } from '../bots/bot-chat-tree'
import type { OrchestrationSessionWorkerState } from '../orchestration-session-workers'
import type { WorktreeStatus } from '../worktree/row-display/worktree-status-rollup'

/** The four canonical status conditions shown across chat listings, workers, and active chats. */
export type ChatConditionStatus = 'done' | 'resolve' | 'working' | 'needs-you'

export function classifyBotChatCondition(
  chat: Pick<
    BotChatTreeChat,
    | 'live'
    | 'running'
    | 'runningTotal'
    | 'finished'
    | 'failedTotal'
    | 'closed'
    | 'turnDone'
    | 'lastActiveAt'
  >,
  options?: { hasIssue?: boolean }
): ChatConditionStatus | null {
  if (chat.live === 'needs-you' || chat.running.some((worker) => worker.state === 'needs-you')) {
    return 'needs-you'
  }
  const hasRunningWorkerIssue = chat.running.some(
    (worker) => worker.state === 'failed' || worker.state === 'unreachable'
  )
  if (options?.hasIssue || hasRunningWorkerIssue) {
    return 'resolve'
  }
  if (chat.live === 'replying' || chat.runningTotal > 0) {
    return 'working'
  }
  if (chat.failedTotal > 0 || chat.finished.some((worker) => worker.state === 'failed')) {
    return 'resolve'
  }
  if (!chat.closed && (chat.turnDone !== undefined || chat.lastActiveAt > 0)) {
    return 'done'
  }
  return null
}

export function classifyWorkerCondition(
  state: BotChatTreeWorker['state'] | OrchestrationSessionWorkerState
): ChatConditionStatus {
  switch (state) {
    case 'needs-you':
      return 'needs-you'
    case 'failed':
    case 'unreachable':
      return 'resolve'
    case 'running':
    case 'working':
    case 'asking-bot':
      return 'working'
    case 'done':
    case 'completed':
    case 'stopped':
    case 'unverifiable':
      return 'done'
  }
}

export function classifyAgentDotCondition(
  state: AgentDotState | WorktreeStatus | null | undefined
): ChatConditionStatus | null {
  switch (state) {
    case 'waiting':
    case 'blocked':
    case 'permission':
      return 'needs-you'
    case 'failed':
    case 'interrupted':
    case 'unverifiable':
    case 'unconfirmed':
      return 'resolve'
    case 'working':
    case 'monitoring':
      return 'working'
    case 'done':
    case 'idle':
    case 'active':
      return 'done'
    case 'inactive':
    case null:
    case undefined:
      return null
  }
}

/** What a main chat's live children (its workers and subagents) ask of it; null when none runs. */
export type ChatChildWork = 'needs-you' | 'working' | null

/** A main chat reads its live children too: one waiting on the user makes it Needs You, and one
 *  still working keeps it from reading Done until every child has finished. */
export function chatConditionWithChildWork(
  own: ChatConditionStatus | null,
  childWork: ChatChildWork
): ChatConditionStatus | null {
  if (childWork === 'needs-you') {
    return 'needs-you'
  }
  if (childWork === 'working' && (own === 'done' || own === null)) {
    return 'working'
  }
  return own
}

export function classifyActiveChatCondition(input: {
  isWorking: boolean
  hasPendingPrompt: boolean
  hasIssue: boolean
  hasActivity: boolean
  childWork?: ChatChildWork
}): ChatConditionStatus | null {
  return chatConditionWithChildWork(activeChatOwnCondition(input), input.childWork ?? null)
}

function activeChatOwnCondition(input: {
  isWorking: boolean
  hasPendingPrompt: boolean
  hasIssue: boolean
  hasActivity: boolean
}): ChatConditionStatus | null {
  if (input.hasPendingPrompt) {
    return 'needs-you'
  }
  if (input.hasIssue) {
    return 'resolve'
  }
  if (input.isWorking) {
    return 'working'
  }
  if (input.hasActivity) {
    return 'done'
  }
  return null
}

/** Whether the chat's latest root turn ended without finishing: a provider failure, a Stop, or a
 *  proven unsolicited exit. A later successful turn clears it. */
export function latestRootTurnStoppedOrFailed(items: readonly AgentJournalRenderItem[]): boolean {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index]!
    const turn = readAgentJournalTurn(item.body)
    if (!turn || !isRootAgentJournalItem(item)) {
      continue
    }
    const verdict = agentTurnVerdict({
      state: turn.state,
      outcome: readAgentJournalTurnOutcome(turn)
    })
    return verdict === 'failure' || verdict === 'cancellation' || verdict === 'interruption'
  }
  return false
}
