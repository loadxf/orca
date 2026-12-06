import type { AgentReadEntry } from '../../../shared/agent-conversations/agent-conversation-contracts'
import { readPromptSuggestionText } from '../agent-session-wire/publication/subscribers/agent-session-prompt-suggestion-text'

// Bounded so a suggestion costs a short request however long the chat or its last reply is.
export const SUGGESTED_REPLY_READ_LIMIT = 12
const MAX_MESSAGES = 8
const MAX_MESSAGE_CHARS = 1500
const MAX_CONVERSATION_CHARS = 8000

const SPEAKERS: Partial<Record<string, string>> = { user: 'Person', assistant: 'Agent' }

/** A reply's end holds its question or its next step; a person's message leads with its ask. */
function shortened(text: string, keepEnd: boolean): string {
  if (text.length <= MAX_MESSAGE_CHARS) {
    return text
  }
  return keepEnd
    ? `…${text.slice(text.length - MAX_MESSAGE_CHARS)}`
    : `${text.slice(0, MAX_MESSAGE_CHARS)}…`
}

/** The task for a tool-free agent, or null when the chat has no exchange to answer yet. */
export function buildSuggestedReplyPrompt(entries: readonly AgentReadEntry[]): string | null {
  const lines: string[] = []
  let length = 0
  const messages = entries.filter(
    (entry): entry is Extract<AgentReadEntry, { kind: 'message' }> =>
      entry.kind === 'message' && SPEAKERS[entry.role] !== undefined && entry.text.trim() !== ''
  )
  for (const entry of messages.slice(-MAX_MESSAGES).toReversed()) {
    const line = `${SPEAKERS[entry.role]}: ${shortened(entry.text.trim(), entry.role === 'assistant')}`
    if (lines.length > 0 && length + line.length > MAX_CONVERSATION_CHARS) {
      break
    }
    lines.unshift(line)
    length += line.length
  }
  if (messages.at(-1)?.role !== 'assistant') {
    return null
  }
  return [
    'A person is chatting with their AI agent. Below is the end of their conversation, oldest first.',
    'Write the one message the person will most likely send next, in their own voice: short, concrete and ready to send as it is.',
    'If the agent asked something, answer it as the person most likely would. Do not use tools, and do not do the work yourself.',
    'Reply with the message text only: no quotes, no label, no explanation.',
    '',
    '<conversation>',
    ...lines,
    '</conversation>'
  ].join('\n')
}

/** The agent's answer as a composer can hold it, or null when it gave none worth showing. */
export function readSuggestedReplyText(output: string): string | null {
  const text = output
    .trim()
    .replace(/^(?:person|user|me)\s*:\s*/i, '')
    .replace(/^"([\s\S]*)"$|^“([\s\S]*)”$/, '$1$2')
    .trim()
  return readPromptSuggestionText(text)
}
