import { randomUUID } from 'node:crypto'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { nativeChatProseToMarkdown } from '../../shared/native-chat/transcript/row-content/native-chat-prose'
import {
  FINISH_REVIEW_PROMPT,
  parseFinishReviewReply,
  type ForkFinishChatResult
} from '../../shared/fork-bots/fork-chat-actions'
import { botChatReads } from '../bots/bot-chat-reads'
import { requireStructuredHost } from '../bots/bot-chat-session'
import { botMessageBody } from '../bots/bot-run-message-body'
import { sendAgentTurn } from '../runtime/orchestration/turn-delivery/send-agent-turn'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { archiveChatSession } from './fork-chat-archive'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'

const CALLER_KEY = 'fork:finish-chat'
const FINISH_REVIEW_TIMEOUT_MS = 180_000

const inFlightFinishes = new Set<string>()

export async function finishChat(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  sessionId: string
): Promise<ForkFinishChatResult> {
  assertForkOwner(caller, 'finishing a chat')
  if (inFlightFinishes.has(sessionId)) {
    throw new Error('finish_in_progress: Finish is already running on this chat.')
  }
  const host = await requireStructuredHost(runtime)
  const record = host.deps.store.getConversation(sessionId)
  if (!record) {
    throw new Error('chat_not_found: that chat does not exist.')
  }
  const status = host.readStatusSummary(sessionId)
  if (status?.status === 'working') {
    throw new Error('chat_still_working: wait for this chat to stop before running Finish.')
  }

  inFlightFinishes.add(sessionId)
  try {
    const startedAt = Date.now()
    const reply = await runFinishReviewTurn(runtime, host, sessionId, startedAt)
    const verdict = parseFinishReviewReply(reply)
    if (verdict.outcome === 'still-open') {
      return {
        outcome: 'still-open',
        sessionId,
        items: verdict.items,
        reply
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

async function runFinishReviewTurn(
  runtime: OrcaRuntimeService,
  host: Awaited<ReturnType<typeof requireStructuredHost>>,
  sessionId: string,
  startedAt: number
): Promise<string> {
  const cleanup: { unsubscribe: (() => void) | null; timer: ReturnType<typeof setTimeout> | null } =
    {
      unsubscribe: null,
      timer: null
    }

  const completionPromise = new Promise<'success' | 'failed'>((resolve, reject) => {
    cleanup.timer = setTimeout(() => {
      reject(new Error('finish_timeout: the chat took too long to complete its Finish review.'))
    }, FINISH_REVIEW_TIMEOUT_MS)

    cleanup.unsubscribe = host.subscribeTurnCompletions({
      id: `fork-finish:${randomUUID()}`,
      sessionId,
      emit: (event) => {
        if (event.type !== 'completion' || event.completion.sessionId !== sessionId) {
          return
        }
        resolve(event.completion.outcome === 'success' ? 'success' : 'failed')
      },
      onClosed: (closedId) => {
        if (closedId === sessionId) {
          reject(new Error('finish_closed: the chat closed before Finish completed.'))
        }
      }
    })
  })

  try {
    const outcome = await sendAgentTurn({
      kind: 'structured-session',
      host,
      sessionId,
      callerKey: CALLER_KEY,
      turn: {
        body: botMessageBody(FINISH_REVIEW_PROMPT),
        operationId: mintAgentSessionOperationId(Date.now()),
        expectedRuntimeFence: host.deps.store.requireWritableRecord(sessionId).lease.runtimeFence,
        delivery: 'queue'
      }
    })
    if (outcome.kind === 'refused') {
      throw new Error(outcome.refusal.message ?? 'Could not run Finish on this chat.')
    }
    if (outcome.kind === 'sent' && outcome.submission?.dispatchState === 'rejected') {
      throw new Error(outcome.submission.reason ?? 'The chat rejected the Finish review turn.')
    }

    const completion = await completionPromise
    if (completion !== 'success') {
      throw new Error('finish_review_failed: the Finish review turn did not complete cleanly.')
    }

    const items = await botChatReads(runtime).messagesSince(sessionId, startedAt - 5_000)
    const assistantReplies = items.flatMap((item) =>
      item.body.kind === 'message' && item.body.role === 'assistant'
        ? [nativeChatProseToMarkdown(item.body.blocks).trim()]
        : []
    )
    return assistantReplies.at(-1) ?? ''
  } finally {
    if (cleanup.timer !== null) {
      clearTimeout(cleanup.timer)
    }
    cleanup.unsubscribe?.()
  }
}
