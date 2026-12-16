import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  FINISH_REVIEW_PROMPT,
  finishReviewReplyOf,
  parseFinishReviewReply,
  type FinishReviewVerdict,
  type ForkFinishChatResult
} from '../../shared/fork-bots/fork-chat-actions'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { requireStructuredHost } from '../bots/bot-chat-session'
import { botMessageBody } from '../bots/bot-run-message-body'
import { watchBotTurnEnds, type BotTurnEnd } from '../bots/bot-run-turn-watch'
import {
  sendAgentTurn,
  type StructuredSessionTurnOutcome
} from '../runtime/orchestration/turn-delivery/send-agent-turn'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { chatIsIdle, envelope } from '../external-conversations/external-conversation-chat'
import { isUnsettledQueuedMessage } from '../native-chat/agent-session-journal/queued-messages/queued-message-table'
import type { JournalSqlReads } from '../native-chat/agent-session-journal/journal-sql-reads'
import { archiveChatSession } from './fork-chat-archive'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'
import { assertWillyAuthorityCurrent } from '../fork-assistant/willy-owner-authority'

const CALLER_KEY = 'fork:finish-chat'
const CHAT_BUSY =
  'chat_still_working: wait for this chat to stop, and answer or clear what it is waiting on, before running Finalize.'
export const FINISH_REVIEW_TIMEOUT_MS = 180_000

const inFlightFinishes = new Set<string>()

export type FinishReviewHost = Awaited<ReturnType<typeof requireStructuredHost>>

export type NativeFinishReviewTurn = {
  clientMessageId: string
}

export type NativeFinishReviewExecution =
  | {
      kind: 'answered'
      reply: string
      verdict: FinishReviewVerdict
      reviewTurn: NativeFinishReviewTurn
    }
  | { kind: 'timed_out'; reason: string }
  | { kind: 'busy'; reason: string }
  | { kind: 'failed'; code: string; message: string; sent: boolean }

class FinishReviewBusyError extends Error {
  constructor(message: string) {
    super(message)
  }
}

export function isFinishReviewInFlight(...keys: readonly string[]): boolean {
  return keys.some((key) => key.length > 0 && inFlightFinishes.has(key))
}

/** Reserves every alias (`chatId`, `sessionId`) of a chat while a native review runs; null if already active. */
export function acquireFinishReviewSlot(keys: readonly string[]): (() => void) | null {
  const unique = [...new Set(keys.filter((key) => key.length > 0))]
  if (unique.some((key) => inFlightFinishes.has(key))) {
    return null
  }
  for (const key of unique) {
    inFlightFinishes.add(key)
  }
  let released = false
  return () => {
    if (released) {
      return
    }
    released = true
    for (const key of unique) {
      inFlightFinishes.delete(key)
    }
  }
}

function errorCodeOf(message: string, fallback: string): string {
  const match = /^([a-z0-9_]+):/i.exec(message)
  return match?.[1] ?? fallback
}

export async function finishChat(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  sessionId: string
): Promise<ForkFinishChatResult> {
  assertForkOwner(caller, 'finishing a chat')
  const canonicalChatId = createChatOrcaSessionIdResolver()(sessionId)
  if (isFinishReviewInFlight(sessionId, canonicalChatId)) {
    throw new Error('finish_in_progress: Finalize is already running on this chat.')
  }
  const host = await requireStructuredHost(runtime)
  const record = host.deps.store.getConversation(sessionId)
  if (!record) {
    throw new Error('chat_not_found: that chat does not exist.')
  }
  // Idle only: a busy chat would queue the review, where it could show as the person's card.
  if (!chatIsIdle(host, sessionId)) {
    throw new Error(CHAT_BUSY)
  }

  const release = acquireFinishReviewSlot([sessionId, canonicalChatId])
  if (!release) {
    throw new Error('finish_in_progress: Finalize is already running on this chat.')
  }
  try {
    const execution = await executeNativeFinishReview(host, sessionId, {
      beforeDispatch: async () => {
        assertWillyAuthorityCurrent(caller)
        return null
      }
    })
    if (execution.kind === 'busy' || execution.kind === 'timed_out') {
      throw new Error(execution.reason)
    }
    if (execution.kind === 'failed') {
      throw new Error(execution.message)
    }
    if (execution.verdict.outcome === 'still-open') {
      return {
        outcome: 'still-open',
        sessionId,
        items: caller.kind === 'bot' ? [] : execution.verdict.items,
        reply: caller.kind === 'bot' ? '' : execution.reply
      }
    }
    await archiveChatSession(runtime, caller, sessionId)
    return {
      outcome: 'archived',
      sessionId
    }
  } finally {
    release()
  }
}

/** Runs Orca's native Finalize review turn and parses its verdict without archiving. Its prompt is
 *  Orca's send, not the person's: the chat draws no row for it, so it is never shown as typed,
 *  offered for rewind or put back in the composer. */
export async function executeNativeFinishReview(
  host: FinishReviewHost,
  sessionId: string,
  options?: {
    timeoutMs?: number
    /** Runs inside the chat's write order right before dispatch; return a reason string to refuse as busy. */
    beforeDispatch?: () => Promise<string | null>
  }
): Promise<NativeFinishReviewExecution> {
  const timeoutMs = options?.timeoutMs ?? FINISH_REVIEW_TIMEOUT_MS
  const body = { ...botMessageBody(FINISH_REVIEW_PROMPT), origin: 'card-answer' as const }
  // Watching starts before the send, so a review that ends before the send returns still counts.
  const turns = watchBotTurnEnds(host)
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    let outcome: StructuredSessionTurnOutcome
    try {
      outcome = await sendAgentTurn({
        kind: 'structured-session',
        host,
        sessionId,
        callerKey: CALLER_KEY,
        turn: {
          body,
          operationId: mintAgentSessionOperationId(Date.now()),
          expectedRuntimeFence: host.deps.store.requireWritableRecord(sessionId).lease.runtimeFence,
          delivery: 'queue',
          // Asked again in the chat's write order, so a message that reached it meanwhile refuses this.
          beforeRun: async () => {
            const work = await host.currentWork(sessionId)
            if (
              (work && (work.working() || work.owesAnySend() || work.hasActionablePrompt())) ||
              (await hasUnsettledQueuedCards(host, sessionId))
            ) {
              throw new FinishReviewBusyError(CHAT_BUSY)
            }
            const extraBusyReason = await options?.beforeDispatch?.()
            if (extraBusyReason) {
              throw new FinishReviewBusyError(extraBusyReason)
            }
          }
        }
      })
    } catch (error) {
      if (error instanceof FinishReviewBusyError) {
        return { kind: 'busy', reason: error.message }
      }
      const message = error instanceof Error ? error.message : String(error)
      return {
        kind: 'failed',
        code: errorCodeOf(message, 'finish_dispatch_failed'),
        message,
        sent: false
      }
    }
    if (outcome.kind === 'queued') {
      // Queued behind another card it would run later, as a card the person could edit: take it back.
      await withdrawQueuedReview(host, sessionId, outcome.clientMessageId)
      return { kind: 'busy', reason: CHAT_BUSY }
    }
    if (outcome.kind === 'refused') {
      const message = outcome.refusal.message ?? 'Could not run Finalize on this chat.'
      return {
        kind: 'failed',
        code: outcome.refusal.code ?? errorCodeOf(message, 'finish_refused'),
        message,
        sent: false
      }
    }
    if (outcome.kind === 'sent' && outcome.submission?.dispatchState === 'rejected') {
      const message = outcome.submission.reason ?? 'The chat rejected the Finalize review.'
      return {
        kind: 'failed',
        code: errorCodeOf(message, 'finish_rejected'),
        message,
        sent: false
      }
    }
    const ended = await Promise.race<BotTurnEnd | 'timed_out'>([
      // The watch ends early only when the chat's host stops: its answer can't be read.
      turns
        .next({
          sessionId,
          clientMessageId: outcome.clientMessageId,
          fingerprint: agentSessionSendBodyFingerprint(sessionId, body)
        })
        .catch((): BotTurnEnd => ({ unavailable: 'unread' })),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve('timed_out'), timeoutMs)
      })
    ])
    if (ended === 'timed_out' || 'unavailable' in ended) {
      // A card still queued or handed back must not run, or be edited, after Finalize gave up on it.
      await withdrawQueuedReview(host, sessionId, outcome.clientMessageId)
    }
    if (ended === 'timed_out') {
      try {
        finishReviewReplyOf('timed_out')
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return { kind: 'timed_out', reason: message }
      }
    }
    try {
      const reply = finishReviewReplyOf(ended)
      return {
        kind: 'answered',
        reply,
        verdict: parseFinishReviewReply(reply),
        reviewTurn: {
          clientMessageId: outcome.clientMessageId
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        kind: 'failed',
        code: errorCodeOf(message, 'finish_review_failed'),
        message,
        sent: true
      }
    }
  } finally {
    clearTimeout(timer)
    turns.dispose()
  }
}

/** Whether any card still waits in, or was handed back to, the chat's queue. */
export async function hasUnsettledQueuedCardsFromReads(
  reads: Pick<JournalSqlReads, 'queue'>
): Promise<boolean> {
  const listed = await reads.queue({ kind: 'list', facts: { reopenFloor: null } })
  return listed.kind === 'list' && listed.cards.some(isUnsettledQueuedMessage)
}

/** Whether any card still waits in, or was handed back to, the chat's queue: the review would
 *  run behind it, or as a card itself. */
export async function hasUnsettledQueuedCards(
  host: FinishReviewHost,
  sessionId: string
): Promise<boolean> {
  return hasUnsettledQueuedCardsFromReads(await host.journalReads(sessionId))
}

/** Deletes the review's queued card, if it is still one; a message already sent is left alone. */
async function withdrawQueuedReview(
  host: FinishReviewHost,
  sessionId: string,
  messageId: string
): Promise<void> {
  const fields = { messageId }
  const withdrawal = envelope(host, { sessionId }, 'agentSession.queuedMessageDelete', fields)
  if (withdrawal) {
    await host
      .queuedMessageDelete({ callerKey: CALLER_KEY }, { envelope: withdrawal, ...fields })
      .catch(() => undefined)
  }
}
