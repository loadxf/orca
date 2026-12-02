// Plan 6.1 and 17 (A13): a message from Slack, GitHub or Linear never lands in a chat of the
// assistant's that has tools. Whatever chat a conversation would go to, if it is the assistant's
// and not an outside chat, the conversation gets an outside chat of its own instead; the link then
// follows it there, so later messages in the thread go to the same outside chat.
import type { ExternalConversationBot } from '../../shared/connectors/external-conversation-link'
import type { LinkableChat } from '../external-conversations/external-conversation-chat-delivery'
import type { ConversationBots } from '../external-conversations/external-conversation-bots'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { assistantBotId } from './assistant-mark'
import { recordedAssistantChatKind } from './assistant-chat-kind'

/** Whether this chat is the assistant's own (not an agent it started) and is not an outside chat. */
export function isAssistantChatWithTools(
  sessionId: string,
  assistant: string | null = assistantBotId(),
  botOfChat: (sessionId: string) => { botId: string; agent: boolean } | null = forkBotOfSession,
  kindOf: (sessionId: string) => 'yours' | 'outside' | null = recordedAssistantChatKind
): boolean {
  if (!assistant) {
    return false
  }
  const owner = botOfChat(sessionId)
  return owner?.botId === assistant && !owner.agent && kindOf(sessionId) !== 'outside'
}

/** The chat a connector conversation goes to: unchanged unless it is a chat of the assistant's with
 *  tools, when a new outside chat of the assistant (no `yours`, so recorded outside) takes it. */
export async function connectorChatForAssistant(
  chat: LinkableChat,
  bots: Pick<ConversationBots, 'open'> | undefined,
  assistant: string | null = assistantBotId(),
  withTools: (sessionId: string) => boolean = (id) => isAssistantChatWithTools(id, assistant)
): Promise<LinkableChat> {
  if (!assistant || !withTools(chat.sessionId)) {
    return chat
  }
  if (!bots) {
    throw new Error('bot_not_found')
  }
  const bot: ExternalConversationBot = { kind: 'bot', botId: assistant }
  return { ...(await bots.open(bot)), bot }
}
