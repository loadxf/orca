import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { AgentSessionPromptSuggestion } from '../../../../../../src/shared/agent-session/agent-session-wire'
import type { NativeChatSuggestedReplyOffer } from '../../../../../../src/shared/native-chat/input/composer/native-chat-suggested-reply-prefill'

// Each chat's live read publishes Orca's suggested reply here; its composer reads it by session.
const offers = new Map<string, NativeChatSuggestedReplyOffer>()
const MAX_OFFERS = 64
const listeners = new Set<() => void>()

function publish(sessionId: string, suggestion: AgentSessionPromptSuggestion | null): void {
  const current = offers.get(sessionId)
  if (suggestion?.origin === 'orca') {
    if (current?.id === suggestion.id) {
      return
    }
    offers.delete(sessionId)
    offers.set(sessionId, { id: suggestion.id, text: suggestion.text })
    for (const oldest of offers.keys()) {
      if (offers.size <= MAX_OFFERS) {
        break
      }
      offers.delete(oldest)
    }
  } else if (!offers.delete(sessionId)) {
    return
  }
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Called by the chat's live read with the host's current suggestion. */
export function usePublishMobileSuggestedReply(
  sessionId: string | null,
  suggestion: AgentSessionPromptSuggestion | null | undefined
): void {
  useEffect(() => {
    if (sessionId) {
      publish(sessionId, suggestion ?? null)
    }
  }, [sessionId, suggestion])
}

export function useMobileSuggestedReply(
  sessionId: string | null
): NativeChatSuggestedReplyOffer | null {
  const read = useCallback(() => (sessionId ? (offers.get(sessionId) ?? null) : null), [sessionId])
  return useSyncExternalStore(subscribe, read, read)
}
