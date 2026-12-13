// Plan 6.1 and 17 (A15): what goes into a chat of the assistant's that has tools. Only you type
// into it (the window, or a phone or computer marked as yours); Orca's own notices and runs do not
// come through these commands. Another bot's request goes to an outside chat of its own.
import type { RpcContext } from '../runtime/rpc/core'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import { isAssistantSessionWithTools } from './assistant-provider-tools'
import { assistantBotId } from './assistant-mark'

/** The commands that put a person's words or decisions into a chat, or change what it does next:
 *  what it is sent, what waits in its queue, whether its turn goes on, and the chat itself. */
export const TYPES_INTO_CHAT: ReadonlySet<string> = new Set([
  'agentSession.send',
  'agentSession.queuedMessageUpdate',
  'agentSession.queuedMessageSend',
  'agentSession.rewind',
  'agentSession.threadGoal',
  'agentSession.respondToQuestion',
  'agentSession.respondToApproval',
  'agentSession.conversationCommand',
  'agentSession.setOption',
  'agentSession.continueInterrupted',
  'agentSession.sendRecorded',
  'agentSession.skipAsyncQuestions',
  'agentSession.approveAutoReviewDenial',
  'agentSession.queuedMessageDelete',
  'agentSession.queuedMessageMove',
  'agentSession.queuedMessagesResume',
  'agentSession.queuedMessageEditHold',
  'agentSession.cancel',
  'agentSession.cancelUsageLimitContinue',
  'agentSession.restartContinue',
  'agentSession.close',
  'agentSession.delete'
])

/** The chats a command names: in its envelope, at the top, or listed (a restart's continue, where
 *  none listed means every chat it can). */
export function namedSessions(params: unknown): unknown[] | 'every' {
  if (typeof params !== 'object' || params === null) {
    return []
  }
  if ('sessionIds' in params || !('sessionId' in params || 'envelope' in params)) {
    const ids = 'sessionIds' in params ? params.sessionIds : undefined
    return Array.isArray(ids) ? ids : 'every'
  }
  if (!('envelope' in params)) {
    return [params.sessionId]
  }
  const { envelope } = params
  return typeof envelope === 'object' && envelope !== null && 'sessionId' in envelope
    ? [envelope.sessionId]
    : []
}

export const YOURS_CHAT_REFUSAL =
  'assistant_chat_yours: only the owner types into this chat of the assistant (in the Orca window, or on a phone or computer they marked as theirs). Nothing was sent.'

export function assertMayTypeIntoAssistantChat(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'>,
  withTools: (sessionId: string) => boolean = isAssistantSessionWithTools
): void {
  if (!TYPES_INTO_CHAT.has(request.method)) {
    return
  }
  if (isOwnerRpcCaller(context.caller)) {
    return
  }
  const named = namedSessions(request.params)
  if (
    named === 'every' ||
    named.some((sessionId) => typeof sessionId === 'string' && withTools(sessionId))
  ) {
    throw new Error(YOURS_CHAT_REFUSAL)
  }
}

/** A request to the assistant from a bot or an agent opens an outside chat, unless it is addressed
 *  to an outside chat it already has. */
export function assistantRequestNeedsOutsideChat(
  receiving: { bot: { id: string }; via: 'alias' | 'address'; chat: string | null },
  assistant: string | null,
  withTools: (sessionId: string) => boolean = (sessionId) =>
    isAssistantSessionWithTools(sessionId, assistant)
): boolean {
  if (!assistant || receiving.bot.id !== assistant) {
    return false
  }
  return receiving.via === 'alias' || receiving.chat === null || withTools(receiving.chat)
}

/** Where a request to a bot is received: for the assistant, in a new chat when it must be outside. */
export function withAssistantOutsideChat<
  T extends Parameters<typeof assistantRequestNeedsOutsideChat>[0]
>(receiving: T): T & { newChat?: boolean } {
  return assistantRequestNeedsOutsideChat(receiving, assistantBotId())
    ? { ...receiving, newChat: true }
    : receiving
}
