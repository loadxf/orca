import type { AgentReadEntry } from '../../../shared/agent-conversations/agent-conversation-contracts'
import { readPromptSuggestionText } from '../agent-session-wire/publication/subscribers/agent-session-prompt-suggestion-text'
import { SUGGESTED_REPLY_PROMPT_OPENING } from '../../../shared/text-generation/text-task-prompt-openings'

// Bounded so a suggestion costs a short request however long the chat or its last reply is.
const MAX_MESSAGES = 8
const MAX_MESSAGE_CHARS = 1500
const MAX_CONVERSATION_CHARS = 8000

const SPEAKERS: Partial<Record<string, string>> = { user: 'Person', assistant: 'Agent' }

type Message = Extract<AgentReadEntry, { kind: 'message' }>

/** A reply's end holds its question or its next step; a person's message leads with its ask. */
function line(entry: Message): string {
  const text = entry.text.trim()
  const short =
    text.length <= MAX_MESSAGE_CHARS
      ? text
      : entry.role === 'assistant'
        ? `\u2026${text.slice(text.length - MAX_MESSAGE_CHARS)}`
        : `${text.slice(0, MAX_MESSAGE_CHARS)}\u2026`
  return `${SPEAKERS[entry.role]}: ${short}`
}

/** The task for a tool-free agent, or null when the chat has no exchange to answer yet. The
 *  person's latest message is always in it, then the newest replies, then earlier context. */
export function buildSuggestedReplyPrompt(entries: readonly AgentReadEntry[]): string | null {
  const messages = entries.filter(
    (entry): entry is Message =>
      entry.kind === 'message' && SPEAKERS[entry.role] !== undefined && entry.text.trim() !== ''
  )
  const asked = messages.findLastIndex((entry) => entry.role === 'user')
  if (asked === -1 || messages.at(-1)?.role !== 'assistant') {
    return null
  }
  const person = line(messages[asked])
  let length = person.length
  const fits = (next: string, count: number) =>
    count < MAX_MESSAGES && length + next.length <= MAX_CONVERSATION_CHARS
  const replies: string[] = []
  for (const entry of messages.slice(asked + 1).toReversed()) {
    const next = line(entry)
    if (replies.length > 0 && !fits(next, replies.length + 1)) {
      break
    }
    replies.unshift(next)
    length += next.length
  }
  const earlier: string[] = []
  for (const entry of messages.slice(0, asked).toReversed()) {
    const next = line(entry)
    if (!fits(next, earlier.length + replies.length + 1)) {
      break
    }
    earlier.unshift(next)
    length += next.length
  }
  const skipped = messages.length - asked - 1 - replies.length
  return [
    SUGGESTED_REPLY_PROMPT_OPENING,
    'Below is the end of their conversation, oldest first. Write it in their own voice: short, concrete and ready to send as it is.',
    'If the agent asked something, answer it as the person most likely would. Do not use tools, and do not do the work yourself.',
    'Reply with the message text only: no quotes, no label, no explanation.',
    '',
    '<conversation>',
    ...earlier,
    person,
    ...(skipped > 0 ? ['Agent: \u2026'] : []),
    ...replies,
    '</conversation>'
  ].join('\n')
}

/** The agent's answer as a composer can hold it, or null when it gave none worth showing. */
export function readSuggestedReplyText(output: string): string | null {
  const text = output
    .trim()
    .replace(/^(?:person|user|me)\s*:\s*/i, '')
    // Curly quotes as escapes: the server bundle must stay ASCII.
    .replace(/^"([\s\S]*)"$|^\u201C([\s\S]*)\u201D$/, '$1$2')
    .trim()
  return readPromptSuggestionText(text)
}
