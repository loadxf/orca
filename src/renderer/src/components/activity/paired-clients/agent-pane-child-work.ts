import { useCallback, useSyncExternalStore } from 'react'
import type { ChatChildWork } from '../../../../../shared/fork-bots/chat-condition-status'

// The Agents-list publisher's busy and asking parents, read per pane: it collects them on its own
// throttled cadence and wakes only the panes whose verdict changed.
let reader: ((paneKey: string) => ChatChildWork) | null = null
const listeners = new Map<string, Set<() => void>>()

export function setAgentPaneChildWorkReader(
  next: ((paneKey: string) => ChatChildWork) | null
): void {
  reader = next
  for (const set of listeners.values()) {
    set.forEach((listener) => listener())
  }
}

export function notifyAgentPaneChildWork(paneKeys: Iterable<string>): void {
  for (const paneKey of paneKeys) {
    listeners.get(paneKey)?.forEach((listener) => listener())
  }
}

const noSubscribe = () => () => {}

/** What agents this pane started ask of it, in any workspace, as the Agents list counts them; null
 *  reads nothing. */
export function useAgentPaneChildWork(paneKey: string | null): ChatChildWork {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (paneKey === null) {
        return noSubscribe()
      }
      let set = listeners.get(paneKey)
      if (!set) {
        set = new Set()
        listeners.set(paneKey, set)
      }
      set.add(listener)
      return () => {
        set.delete(listener)
        if (set.size === 0) {
          listeners.delete(paneKey)
        }
      }
    },
    [paneKey]
  )
  const read = useCallback(() => (paneKey === null ? null : (reader?.(paneKey) ?? null)), [paneKey])
  return useSyncExternalStore(subscribe, read)
}
