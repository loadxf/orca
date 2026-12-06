// One composer's handling of Orca's suggested reply, shared by the desktop and phone composers: it
// fills only an empty box, once per suggestion, and takes back only text the person left untouched.

export type NativeChatSuggestedReplyOffer = { id: string; text: string }

export type NativeChatSuggestedReplyStep =
  | { kind: 'set'; text: string }
  | { kind: 'clear' }
  | { kind: 'none' }

type Memory = { id: string; inserted: string | null }

const MAX_REMEMBERED_SCOPES = 64
// Keyed by composer scope, so a remount or a return to the chat never fills it again.
const memories = new Map<string, Memory>()

function remember(scopeKey: string, memory: Memory): void {
  memories.delete(scopeKey)
  memories.set(scopeKey, memory)
  for (const oldest of memories.keys()) {
    if (memories.size <= MAX_REMEMBERED_SCOPES) {
      break
    }
    memories.delete(oldest)
  }
}

/** What the composer does now. `canFill` is false while the person is composing (an IME, a held
 *  dictation) or the box can't take text; a suggestion first seen then is skipped for good. */
export function nativeChatSuggestedReplyStep(
  scopeKey: string,
  offer: NativeChatSuggestedReplyOffer | null,
  draft: string,
  canFill: boolean
): NativeChatSuggestedReplyStep {
  const memory = memories.get(scopeKey)
  const untouched = memory?.inserted != null && draft === memory.inserted
  if (offer && memory?.id !== offer.id) {
    const fills = canFill && (draft === '' || untouched) && offer.text !== ''
    remember(scopeKey, { id: offer.id, inserted: fills ? offer.text : null })
    if (fills) {
      return { kind: 'set', text: offer.text }
    }
    return untouched ? { kind: 'clear' } : { kind: 'none' }
  }
  if (!memory || memory.inserted === null) {
    return { kind: 'none' }
  }
  if (!untouched) {
    // The person made it theirs; it is a draft now, never taken back.
    remember(scopeKey, { id: memory.id, inserted: null })
    return { kind: 'none' }
  }
  if (!offer) {
    // A turn started or the suggestion went stale: take back the text nobody touched.
    remember(scopeKey, { id: memory.id, inserted: null })
    return { kind: 'clear' }
  }
  return { kind: 'none' }
}

/** The box holds the suggestion exactly as Orca put it there. */
export function nativeChatShowsSuggestedReply(scopeKey: string, draft: string): boolean {
  const inserted = memories.get(scopeKey)?.inserted
  return inserted != null && inserted !== '' && draft === inserted
}

/** The person cleared it: it is never put back. */
export function dismissNativeChatSuggestedReply(scopeKey: string): void {
  const memory = memories.get(scopeKey)
  if (memory) {
    remember(scopeKey, { id: memory.id, inserted: null })
  }
}

/** The draft a returned or refused send goes back into: an untouched suggestion gives way, so
 *  the person's own text never merges with it. */
export function withoutNativeChatSuggestedReply(scopeKey: string, draft: string): string {
  if (!nativeChatShowsSuggestedReply(scopeKey, draft)) {
    return draft
  }
  dismissNativeChatSuggestedReply(scopeKey)
  return ''
}
