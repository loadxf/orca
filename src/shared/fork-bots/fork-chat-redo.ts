// Edit and Retry on a chat's rows (desktop and phone): which rows offer them and what they act on.
import type { NativeChatMessage } from '../native-chat/native-chat-types'
import { isEarlierChatRow } from './fork-chat-earlier'

/** The person's own message in this record: what Edit changes and Retry sends again. */
export function isPersonsChatRow(message: NativeChatMessage): boolean {
  return (
    message.role === 'user' &&
    message.source === 'transcript' &&
    !message.from &&
    !message.orcaNotice &&
    !message.command &&
    !message.automationRun &&
    !message.asker &&
    !message.unsent &&
    !message.queued &&
    !isEarlierChatRow(message)
  )
}

/** The person's message a reply answers, which Retry sends again. */
export function chatRowBeforeReply(
  messages: readonly NativeChatMessage[],
  replyId: string
): NativeChatMessage | null {
  for (let at = messages.findIndex((row) => row.id === replyId) - 1; at >= 0; at -= 1) {
    if (isPersonsChatRow(messages[at])) {
      return messages[at]
    }
  }
  return null
}

/** The chat's newest reply of its own agent, the one Retry is offered on. */
export function latestChatReplyId(messages: readonly NativeChatMessage[]): string | null {
  for (let at = messages.length - 1; at >= 0; at -= 1) {
    const row = messages[at]
    const words = row.blocks.some((block) => block.type === 'text')
    if (row.role === 'assistant' && words && !row.from && !isEarlierChatRow(row)) {
      return row.id
    }
    if (isPersonsChatRow(row)) {
      return null
    }
  }
  return null
}

/** A message's words, which Retry sends again; null when it holds anything else (an image). */
export function chatRowResendText(message: NativeChatMessage): string | null {
  const words = message.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : []))
  return words.length === message.blocks.length && words.join('').trim() ? words.join('\n') : null
}

/** The agents whose chats go back to an earlier message in place; any other goes on in a new
 *  record of the same agent. */
export function chatAgentGoesBackInPlace(agent: string | null): boolean {
  return agent === 'claude' || agent === 'codex'
}
