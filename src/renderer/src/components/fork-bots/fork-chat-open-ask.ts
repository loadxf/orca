import { useEffect, useSyncExternalStore } from 'react'

/** What a chat row's menu asks the chat to run once it opens: Get status, or its options menu. */
export type ForkChatOpenAsk = 'status' | 'options'

type PendingAsk = { sessionId: string; ask: ForkChatOpenAsk; at: number }

// An open that never lands (an offline host, a closed tab) drops its ask, so a later visit can't fire it.
const ASK_TTL_MS = 30_000
let pending: PendingAsk | null = null
const listeners = new Set<() => void>()

function settle(next: PendingAsk | null): void {
  pending = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The newest ask replaces any earlier one; the row opens the chat right after. */
export function askForkChatOnOpen(sessionId: string, ask: ForkChatOpenAsk): void {
  settle({ sessionId, ask, at: Date.now() })
}

/**
 * Runs this chat's ask once: `run` returns false while the chat can't take it yet (still loading,
 * hidden behind another tab, no model menu), and the ask waits for a later render.
 */
export function useForkChatOpenAsk(
  sessionId: string,
  run: (ask: ForkChatOpenAsk) => boolean
): void {
  const ask = useSyncExternalStore(subscribe, () =>
    pending?.sessionId === sessionId ? pending : null
  )
  useEffect(() => {
    if (!ask || pending !== ask) {
      return
    }
    if (Date.now() - ask.at > ASK_TTL_MS) {
      settle(null)
    } else if (run(ask.ask)) {
      settle(null)
    }
  })
}
