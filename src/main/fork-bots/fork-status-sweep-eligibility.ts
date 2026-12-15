// Per-chat classification and eligibility evaluation shared by preview and pre-dispatch rechecks.
import { botOfHomeWorkspace } from '../../shared/bots/bot-homes'
import { defaultAgentChatLabel } from '../../shared/agent-session/conversation-naming/agent-session-chat-label'
import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import type {
  ForkStatusSweepCallerSummary,
  ForkStatusSweepChatBase,
  ForkStatusSweepChatKind,
  ForkStatusSweepSkipReason
} from '../../shared/fork-bots/fork-status-sweep'
import { isBotBackgroundRun } from '../bots/bot-background-run-records'
import type { AgentSessionRecordReader } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import {
  structuredSessionMailReachWith,
  type StructuredSessionReachContext
} from '../runtime/orchestration/mailbox/routing/structured-session-mail-address'
import { botChatRecordEmpty } from '../runtime/rpc/methods/bots-chats'
import type { FinishReviewHost } from './fork-finish-chat'
import type { StatusSweepDeps, SweepBot } from './fork-status-sweep-deps'

export type EvaluatedCandidate = {
  base: ForkStatusSweepChatBase
  record: AgentSessionConversationView | null
  eligible: boolean
  skipReason?: ForkStatusSweepSkipReason
  reason: string
}

export function recordLastActiveAt(record: AgentSessionConversationView): number | null {
  const candidate = record.lastTurn?.at ?? record.updatedAt
  return typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0
    ? candidate
    : null
}

function recordTitle(record: AgentSessionConversationView): string {
  const named = record.conversationName?.trim()
  return named || defaultAgentChatLabel(record.provider)
}

export function classifyChatRecord(
  record: AgentSessionConversationView,
  chatId: string,
  bots: readonly SweepBot[],
  rootOf: (id: string) => string,
  now: number
): ForkStatusSweepChatBase {
  const bot = botOfHomeWorkspace(bots, record.location.workspaceId)
  const lastActiveAt = recordLastActiveAt(record)
  const dormantMs = lastActiveAt === null ? null : Math.max(0, now - lastActiveAt)
  if (bot) {
    const homeRoot = bot.chatSessionId ? rootOf(bot.chatSessionId) : null
    return {
      chatId,
      sessionId: record.sessionId,
      chatKind: 'bot',
      title: recordTitle(record),
      botId: bot.id,
      botName: bot.name,
      isHomeChat:
        homeRoot !== null && (chatId === homeRoot || record.sessionId === bot.chatSessionId),
      workspaceId: record.location.workspaceId,
      worktreeId: null,
      provider: record.provider,
      lastActiveAt,
      dormantMs
    }
  }
  return {
    chatId,
    sessionId: record.sessionId,
    chatKind: 'agent',
    title: recordTitle(record),
    botId: null,
    botName: null,
    isHomeChat: false,
    workspaceId: record.location.workspaceId,
    worktreeId:
      record.location.workspaceKind === 'git-worktree' ? record.location.workspaceId : null,
    provider: record.provider,
    lastActiveAt,
    dormantMs
  }
}

export function isChatArchivedNow(
  deps: Pick<StatusSweepDeps, 'readChatArchive'>,
  chatId: string,
  sessionId: string
): boolean {
  return (
    deps.readChatArchive(chatId) !== null ||
    (sessionId !== chatId && deps.readChatArchive(sessionId) !== null)
  )
}

export async function evaluateRecordEligibility(args: {
  record: AgentSessionConversationView
  chatId: string
  base: ForkStatusSweepChatBase
  caller: ForkStatusSweepCallerSummary
  allowedKinds: ReadonlySet<ForkStatusSweepChatKind>
  cutoffMs: number
  now: number
  host: FinishReviewHost | null
  records: AgentSessionRecordReader
  reachContext: StructuredSessionReachContext
  deps: StatusSweepDeps
}): Promise<EvaluatedCandidate> {
  const {
    record,
    chatId,
    base,
    caller,
    allowedKinds,
    cutoffMs,
    now,
    host,
    records,
    reachContext,
    deps
  } = args

  const skip = (skipReason: ForkStatusSweepSkipReason, reason: string): EvaluatedCandidate => ({
    base,
    record,
    eligible: false,
    skipReason,
    reason
  })

  if (
    caller.chatId !== null &&
    (chatId === caller.chatId ||
      record.sessionId === caller.sessionId ||
      chatId === caller.sessionId)
  ) {
    return skip('caller_chat', 'Excluded caller chat running the status sweep.')
  }

  if (isBotBackgroundRun(deps.backgroundRuns, record)) {
    return skip('background_run', 'Excluded internal bot background run (not a user chat).')
  }

  if (deps.isWorkerSession(record.sessionId, chatId)) {
    return skip('worker_chat', 'Excluded read-only worker/subagent chat.')
  }

  const protectedReason = deps.isProtectedChat(record, chatId)
  if (protectedReason) {
    return skip('protected_chat', protectedReason)
  }

  if (!allowedKinds.has(base.chatKind)) {
    return skip('kind_excluded', `Excluded ${base.chatKind} chat per kind filter.`)
  }

  if (isChatArchivedNow(deps, chatId, record.sessionId)) {
    return skip('already_archived', 'Chat is already archived.')
  }

  if (record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID) {
    return skip(
      'other_host',
      `Chat lives on remote execution host ${record.location.executionHostId}, outside local sweep scope.`
    )
  }

  const reach = structuredSessionMailReachWith(reachContext, records, record)
  if (reach.kind === 'other-host') {
    return skip('other_host', 'Chat lives on another host, outside local sweep scope.')
  }
  if (reach.kind === 'ended' || reach.kind === 'unverifiable') {
    return skip(
      'closed_or_unreachable',
      reach.kind === 'ended'
        ? `Chat is closed (${reach.reason}).`
        : `Chat lineage is unverifiable (${reach.reason}).`
    )
  }

  if (record.neverStarted || botChatRecordEmpty(record)) {
    return skip('empty_chat', 'Chat has no conversation turns yet.')
  }

  if (!host || !host.deps.store.getConversation(record.sessionId)) {
    return skip(
      'closed_or_unreachable',
      'Chat conversation is not loaded or reachable on this host.'
    )
  }

  if (deps.isReviewInFlight(chatId, record.sessionId)) {
    return skip(
      'in_flight_check',
      'A native Get Status / Finalize check is already in flight on this chat.'
    )
  }

  const coordinatorRunReason = deps.coordinatorRunBlockReason(chatId, record.sessionId)
  if (coordinatorRunReason) {
    return skip('coordinator_run_active', coordinatorRunReason)
  }

  if (
    !deps.isChatIdle(host, record.sessionId) ||
    (await deps.isChatWorking(host, record.sessionId)) ||
    (await deps.hasQueuedCards(host, record.sessionId)) ||
    deps.hasActiveChildWorkers(chatId, record.sessionId)
  ) {
    return skip(
      'active_or_busy',
      'Chat is currently active, waiting on a prompt/queued card, or has live child workers.'
    )
  }

  const lastActiveAt = recordLastActiveAt(record)
  if (lastActiveAt === null) {
    return skip('missing_activity_timestamp', 'Chat has no valid last-activity timestamp.')
  }
  const dormantMs = now - lastActiveAt
  // Strictly greater than cutoff: exact boundary (`dormantMs === cutoffMs`) is excluded.
  if (!(dormantMs > cutoffMs)) {
    return skip(
      'within_dormancy_cutoff',
      `Dormant ${Math.max(0, dormantMs)}ms; requires strictly more than ${cutoffMs}ms.`
    )
  }

  return {
    base: { ...base, lastActiveAt, dormantMs },
    record,
    eligible: true,
    reason: `Eligible ${base.chatKind} chat dormant ${dormantMs}ms (> ${cutoffMs}ms).`
  }
}
