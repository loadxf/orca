// Plan 3.2: the assistant is first in the Bots list, and its ongoing chat is first under it.

/** The assistant's entry first; the rest keep their order. Entries are keyed by host, so the
 *  assistant is found by its bot. */
export function withAssistantFirst<T extends { kind: string; bot?: { id: string } }>(
  entries: readonly T[],
  assistantId: string | null | undefined
): T[] {
  const assistant = assistantId
    ? entries.find((entry) => entry.kind === 'bot' && entry.bot?.id === assistantId)
    : undefined
  return assistant ? [assistant, ...entries.filter((entry) => entry !== assistant)] : [...entries]
}

/** For the assistant, its open ongoing (Home) chat first; another bot's chats keep their order. */
export function withOngoingChatFirst<T extends { origin: string; closed?: boolean }>(
  chats: readonly T[],
  isAssistant: boolean
): T[] {
  const ongoing = isAssistant
    ? chats.find((chat) => chat.origin === 'home' && !chat.closed)
    : undefined
  return ongoing ? [ongoing, ...chats.filter((chat) => chat !== ongoing)] : [...chats]
}
