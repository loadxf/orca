// A chat that continued with another model (plan 5.7), or went back to an earlier message in a new
// record, lives on in a new record. Which record it continued from is kept, so an agent's chat stays
// its bot's agent there (fork-session-bot), and its chat view shows the earlier records above it.
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { readForkModelSwitch, type ForkModelSwitch } from '../../shared/fork-bots/fork-model-switch'

const KIND = 'chat-continued-from'
/** How many records one chat may span: its switches and steps back are refused past it, and every
 *  reader follows the chain this far and no further. */
export const MAX_CHAT_RECORDS = 12
const SEED_KIND = 'chat-continuation-seed'

/** How the record continued: the agent it switched to (its divider), or the earlier record's message
 *  it went back to, whose rows from there on are not shown. */
export type ChatContinuationNote = { switched?: ForkModelSwitch; cut?: string }

export type ChatContinuation = ChatContinuationNote & { from: string; at: number }

function readLink(value: unknown): ChatContinuation | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const fields: Record<string, unknown> = { ...value }
  if (typeof fields.from !== 'string' || typeof fields.at !== 'number') {
    return null
  }
  const switched = readForkModelSwitch(fields.switched)
  return {
    from: fields.from,
    at: fields.at,
    ...(switched ? { switched } : {}),
    ...(typeof fields.cut === 'string' && fields.cut ? { cut: fields.cut } : {})
  }
}

export function recordChatContinuation(
  store: ForkStore,
  sessionId: string,
  from: string,
  note: ChatContinuationNote = {},
  now = Date.now()
): void {
  store.write(KIND, sessionId, { from, at: now, ...note })
}

export function readChatContinuation(store: ForkStore, sessionId: string): ChatContinuation | null {
  return readLink(store.read(KIND, sessionId))
}

/** The chat record `sessionId` continued from; null for a chat that started there. */
export function readChatContinuedFrom(store: ForkStore, sessionId: string): string | null {
  return readChatContinuation(store, sessionId)?.from ?? null
}

/** The records the chat went on from, oldest first, at most MAX_CHAT_RECORDS - 1; `whole` is false
 *  when the chain is longer (or loops), which readers treat as unreadable. */
export function readChatChain(
  store: ForkStore,
  sessionId: string
): { links: ChatContinuation[]; whole: boolean } {
  const links: ChatContinuation[] = []
  const seen = new Set([sessionId])
  for (
    let at = readChatContinuation(store, sessionId);
    at;
    at = readChatContinuation(store, at.from)
  ) {
    if (seen.has(at.from) || links.length >= MAX_CHAT_RECORDS - 1) {
      return { links, whole: false }
    }
    seen.add(at.from)
    links.unshift(at)
  }
  return { links, whole: true }
}

/** Whether the chat goes on from an earlier record, so it is no empty chat even before its first
 *  turn; false while the fork store is not loaded. */
export function isContinuedChat(sessionId: string): boolean {
  try {
    return readChatContinuedFrom(getActiveForkStore(), sessionId) !== null
  } catch {
    return false
  }
}

/** A continuation that never took the chat's place. */
export function dropChatContinuation(store: ForkStore, sessionId: string): void {
  store.delete(KIND, sessionId)
  store.delete(SEED_KIND, sessionId)
}

/** The earlier conversation the new record's agent gets with its first turn, never shown. */
export function recordChatSeed(store: ForkStore, sessionId: string, seed: string): void {
  store.write(SEED_KIND, sessionId, seed)
}

export function readChatSeed(store: ForkStore, sessionId: string): string | null {
  const value = store.read(SEED_KIND, sessionId)
  return typeof value === 'string' && value ? value : null
}

export function dropChatSeed(store: ForkStore, sessionId: string): void {
  store.delete(SEED_KIND, sessionId)
}
