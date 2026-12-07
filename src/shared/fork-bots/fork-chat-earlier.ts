// A chat that went on in a new record (another model, or back at an earlier message) keeps showing
// the records before it: their rows come first in the chat, above the divider where the model changed.
import type { NativeChatMessage } from '../native-chat/native-chat-types'
import type { AgentJournalMessageItem } from '../agent-session/journal/agent-session-journal-types'

/** Rows from an earlier record carry this id prefix, so no action reaches for them in this record. */
export const EARLIER_CHAT_ROW_PREFIX = 'earlier:'

export function isEarlierChatRow(message: Pick<NativeChatMessage, 'id'>): boolean {
  return message.id.startsWith(EARLIER_CHAT_ROW_PREFIX)
}

/** The earlier records' rows, oldest first, with the dividers between them; empty for a chat that
 *  started in this record. */
export type ForkChatEarlier = { messages: NativeChatMessage[] }

function isEarlierRow(value: unknown): value is NativeChatMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    value.id.startsWith(EARLIER_CHAT_ROW_PREFIX) &&
    'role' in value &&
    typeof value.role === 'string' &&
    'blocks' in value &&
    Array.isArray(value.blocks)
  )
}

/** A host's answer as rows; anything unreadable reads as none. */
export function readForkChatEarlier(value: unknown): NativeChatMessage[] {
  const messages =
    typeof value === 'object' && value !== null && 'messages' in value ? value.messages : null
  return Array.isArray(messages) ? messages.filter(isEarlierRow) : []
}

/** The new record, its tab's workspace, the message, and whether it was sent again there (Retry);
 *  a message not sent again goes to the new chat's composer. */
export type ForkRewindChatResult = {
  sessionId: string
  workspaceId: string
  blocks: AgentJournalMessageItem['blocks']
  resent: boolean
}
