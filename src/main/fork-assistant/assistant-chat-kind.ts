// Plan 6.1: every chat of the assistant has a kind, set when it is made and never changed. "Yours"
// (its Home chat, side chats you open, a schedule's run at its time) has tools; "outside" (anything
// else) has none, on every provider. A chat with no recorded kind counts as outside.
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { assistantBotId, isAssistantBot } from './assistant-mark'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import type { RpcContext } from '../runtime/rpc/core'
import type { Bot } from '../../shared/bot-types'
import { botOnAgent } from '../bots/bot-chat-agent'
import { readToolFreeAgent } from './assistant-tool-free-agent'

export type AssistantChatKind = 'yours' | 'outside'

export const CHAT_KIND = 'assistant.chatKind'

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

/** At creation only: a kind once recorded never changes. Other bots' chats get none. */
export function recordAssistantChatKind(
  sessionId: string,
  botId: string,
  kind: AssistantChatKind,
  store: ForkStore | null = activeStore()
): void {
  if (!store || !isAssistantBot(botId, store) || store.read(CHAT_KIND, sessionId) !== undefined) {
    return
  }
  store.write(CHAT_KIND, sessionId, kind)
}

/** The kind recorded for this chat or, after a `/clear`, for the chat it continues. */
export function recordedAssistantChatKind(
  sessionId: string,
  store: ForkStore | null = activeStore(),
  chatOf: (sessionId: string) => string = createChatOrcaSessionIdResolver()
): AssistantChatKind | null {
  const value = store?.read(CHAT_KIND, sessionId) ?? store?.read(CHAT_KIND, chatOf(sessionId))
  return value === 'yours' || value === 'outside' ? value : null
}

/** Whether this session is one of the assistant's own chats (not an agent it started) that must run
 *  with no tools: recorded as outside, or never recorded at all. Its ongoing (Home) chat is always
 *  the owner's (plan 3.2), whenever it was made. */
export function isAssistantOutsideChat(
  sessionId: string,
  botOfChat: (sessionId: string) => { botId: string; agent: boolean } | null = forkBotOfSession,
  isHomeChat: (sessionId: string) => boolean = () => false
): boolean {
  const assistantId = assistantBotId()
  if (!assistantId) {
    return false
  }
  const owner = botOfChat(sessionId)
  if (owner?.botId !== assistantId || owner.agent) {
    return false
  }
  return !isHomeChat(sessionId) && recordedAssistantChatKind(sessionId) !== 'yours'
}

export const OUTSIDE_CHAT_REFUSAL =
  'assistant_outside_chat: this chat of the assistant has no tools; it replies with text only.'

/** An `orca` call from an outside chat is refused, in case a provider runs a tool before Orca stops it.
 *  The chat is known by its token, the session the CLI names, or the `callerSessionId` it passes. */
export function assertNotFromOutsideChat(
  sessionIds: readonly unknown[],
  isHomeChat: (sessionId: string) => boolean
): void {
  for (const id of sessionIds) {
    if (
      typeof id === 'string' &&
      id.length > 0 &&
      isAssistantOutsideChat(id, undefined, isHomeChat)
    ) {
      throw new Error(OUTSIDE_CHAT_REFUSAL)
    }
  }
}

/** The chats a call may come from: its token's chat, the session the CLI names, its `callerSessionId`.
 *  The owner's own calls name chats they act on, not chats they come from. */
export function outsideChatCandidates(
  request: { params?: unknown; orchestrationCompatibilityEvidence?: { agentSessionId?: string } },
  context: Pick<RpcContext, 'caller'>
): unknown[] {
  if (isOwnerRpcCaller(context.caller)) {
    return []
  }
  const caller = forkCallerOf(context)
  const params = request.params
  return [
    caller.kind === 'bot' ? caller.sessionId : undefined,
    request.orchestrationCompatibilityEvidence?.agentSessionId,
    typeof params === 'object' && params !== null
      ? Object.getOwnPropertyDescriptor(params, 'callerSessionId')?.value
      : undefined
  ]
}

/** Plan 4.3 (A35): the bot a new chat starts as. An outside chat of the assistant runs on the agent
 *  its owner chose for its tool-free parts, when one is chosen. */
export function onToolFreeAgent(bot: Bot, yours: boolean | undefined): Bot {
  if (yours || bot.id !== assistantBotId()) {
    return bot
  }
  return botOnAgent(bot, readToolFreeAgent() ?? undefined)
}
