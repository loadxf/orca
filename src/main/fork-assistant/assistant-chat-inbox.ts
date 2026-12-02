// Plan 6.1 and 17 (A15): what goes into a chat of the assistant's that has tools. Only you type
// into it (the window, or a phone or computer marked as yours); Orca's own notices and runs do not
// come through these commands. Another bot's request goes to an outside chat of its own.
import type { RpcContext } from '../runtime/rpc/core'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import { isAssistantChatWithTools } from './assistant-outside-routing'
import { assistantBotId } from './assistant-mark'

/** The commands that put a person's words into a chat, and where each names the chat. */
const TYPES_INTO_CHAT = new Set([
  'agentSession.send',
  'agentSession.queuedMessageUpdate',
  'agentSession.queuedMessageSend',
  'agentSession.rewind'
])

function envelopeSession(params: unknown): unknown {
  if (typeof params !== 'object' || params === null || !('envelope' in params)) {
    return undefined
  }
  const { envelope } = params
  return typeof envelope === 'object' && envelope !== null && 'sessionId' in envelope
    ? envelope.sessionId
    : undefined
}

export const YOURS_CHAT_REFUSAL =
  'assistant_chat_yours: only the owner types into this chat of the assistant (in the Orca window, or on a phone or computer they marked as theirs). Nothing was sent.'

export function assertMayTypeIntoAssistantChat(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'>,
  withTools: (sessionId: string) => boolean = isAssistantChatWithTools
): void {
  if (!TYPES_INTO_CHAT.has(request.method)) {
    return
  }
  const sessionId = envelopeSession(request.params)
  if (typeof sessionId === 'string' && withTools(sessionId) && !isOwnerRpcCaller(context.caller)) {
    throw new Error(YOURS_CHAT_REFUSAL)
  }
}

/** A request to the assistant from a bot or an agent opens an outside chat, unless it is addressed
 *  to an outside chat it already has. */
export function assistantRequestNeedsOutsideChat(
  receiving: { bot: { id: string }; via: 'alias' | 'address'; chat: string | null },
  assistant: string | null,
  withTools: (sessionId: string) => boolean = isAssistantChatWithTools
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
