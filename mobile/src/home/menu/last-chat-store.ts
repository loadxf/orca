import { useSyncExternalStore } from 'react'
import type { MobileSessionRouteParams } from '../../session/mobile-session-route'

/** The chat the app showed last: the menu's top-left button opens it again. */
export type LastChat = Readonly<{
  params: MobileSessionRouteParams
  /** When it was shown, so Home can tell it came back from a chat. */
  shownAt: number
}>

let last: LastChat | null = null
const listeners = new Set<() => void>()

export function rememberLastChat(params: MobileSessionRouteParams): void {
  last = { params, shownAt: Date.now() }
  for (const listener of listeners) {
    listener()
  }
}

export function readLastChat(): LastChat | null {
  return last
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useLastChat(): LastChat | null {
  return useSyncExternalStore(subscribe, readLastChat, readLastChat)
}
