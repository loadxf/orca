// A chat that continued with another model (plan 5.7) lives on in a new record. Which record it
// continued from is kept, so an agent's chat stays its bot's agent there: its rules, plugins and
// memory fence follow it (fork-session-bot).
import type { ForkStore } from '../fork-store/fork-store'

const KIND = 'chat-continued-from'

type StoredLink = { from: string; at: number }

function isStoredLink(value: unknown): value is StoredLink {
  return (
    typeof value === 'object' &&
    value !== null &&
    'from' in value &&
    typeof value.from === 'string' &&
    'at' in value &&
    typeof value.at === 'number'
  )
}

export function recordChatContinuation(
  store: ForkStore,
  sessionId: string,
  from: string,
  now = Date.now()
): void {
  const link: StoredLink = { from, at: now }
  store.write(KIND, sessionId, link)
}

/** The chat record `sessionId` continued from; null for a chat that started there. */
export function readChatContinuedFrom(store: ForkStore, sessionId: string): string | null {
  const value = store.read(KIND, sessionId)
  return isStoredLink(value) ? value.from : null
}

/** A continuation that never took the chat's place. */
export function dropChatContinuation(store: ForkStore, sessionId: string): void {
  store.delete(KIND, sessionId)
}
