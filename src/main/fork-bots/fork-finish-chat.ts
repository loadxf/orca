import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  FINISH_REVIEW_PROMPT,
  finishReviewReplyOf,
  parseFinishReviewReply,
  type ForkFinishChatResult
} from '../../shared/fork-bots/fork-chat-actions'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { requireStructuredHost } from '../bots/bot-chat-session'
import { botMessageBody } from '../bots/bot-run-message-body'
import { watchBotTurnEnds, type BotTurnEnd } from '../bots/bot-run-turn-watch'
import { sendAgentTurn } from '../runtime/orchestration/turn-delivery/send-agent-turn'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { chatIsIdle, envelope } from '../external-conversations/external-conversation-chat'
import { isUnsettledQueuedMessage } from '../native-chat/agent-session-journal/queued-messages/queued-message-table'
import { archiveChatSession } from './fork-chat-archive'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'
import { assertWillyAuthorityCurrent } from '../fork-assistant/willy-owner-authority'

const CALLER_KEY = 'fork:finish-chat'
const CHAT_BUSY =
  'chat_still_working: wait for this chat to stop, and answer or clear what it is waiting on, before running Finalize.'
const FINISH_REVIEW_TIMEOUT_MS = 180_000

const inFlightFinishes = new Set<string>()

export async function finishChat(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  sessionId: string
): Promise<ForkFinishChatResult> {
  assertForkOwner(caller, 'finishing a chat')
  if (inFlightFinishes.has(sessionId)) {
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

  inFlightFinishes.add(sessionId)
  try {
    const reply = await runFinishReviewTurn(host, sessionId, caller)
    const verdict = parseFinishReviewReply(reply)
    if (verdict.outcome === 'still-open') {
      return {
        outcome: 'still-open',
        sessionId,
        items: caller.kind === 'bot' ? [] : verdict.items,
        reply: caller.kind === 'bot' ? '' : reply
      }
    }
    await archiveChatSession(runtime, caller, sessionId)
    return {
      outcome: 'archived',
      sessionId
    }
  } finally {
    inFlightFinishes.delete(sessionId)
  }
}

/** The review's own turn's reply. Its prompt is Orca's send, not the person's: the chat draws no
 *  row for it, so it is never shown as typed, offered for rewind or put back in the composer. */
async function runFinishReviewTurn(
  host: Awaited<ReturnType<typeof requireStructuredHost>>,
  sessionId: string,
  caller: ForkCaller
): Promise<string> {
  const body = { ...botMessageBody(FINISH_REVIEW_PROMPT), origin: 'card-answer' as const }
  // Watching starts before the send, so a review that ends before the send returns still counts.
  const turns = watchBotTurnEnds(host)
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const outcome = await sendAgentTurn({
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
            (await queueHoldsCards(host, sessionId))
          ) {
            throw new Error(CHAT_BUSY)
          }
          assertWillyAuthorityCurrent(caller)
        }
      }
    })
    if (outcome.kind === 'queued') {
      // Queued behind another card it would run later, as a card the person could edit: take it back.
      await withdrawQueuedReview(host, sessionId, outcome.clientMessageId)
      throw new Error(CHAT_BUSY)
    }
    if (outcome.kind === 'refused') {
      throw new Error(outcome.refusal.message ?? 'Could not run Finalize on this chat.')
    }
    if (outcome.kind === 'sent' && outcome.submission?.dispatchState === 'rejected') {
      throw new Error(outcome.submission.reason ?? 'The chat rejected the Finalize review.')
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
        timer = setTimeout(() => resolve('timed_out'), FINISH_REVIEW_TIMEOUT_MS)
      })
    ])
    if (ended === 'timed_out' || 'unavailable' in ended) {
      // A card still queued or handed back must not run, or be edited, after Finalize gave up on it.
      await withdrawQueuedReview(host, sessionId, outcome.clientMessageId)
    }
    return finishReviewReplyOf(ended)
  } finally {
    clearTimeout(timer)
    turns.dispose()
  }
}

/** Whether any card still waits in, or was handed back to, the chat's queue: the review would
 *  run behind it, or as a card itself. */
async function queueHoldsCards(
  host: Awaited<ReturnType<typeof requireStructuredHost>>,
  sessionId: string
): Promise<boolean> {
  const listed = await (
    await host.journalReads(sessionId)
  ).queue({ kind: 'list', facts: { reopenFloor: null } })
  return listed.kind === 'list' && listed.cards.some(isUnsettledQueuedMessage)
}

/** Deletes the review's queued card, if it is still one; a message already sent is left alone. */
async function withdrawQueuedReview(
  host: Awaited<ReturnType<typeof requireStructuredHost>>,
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
