import { useEffect, useSyncExternalStore } from 'react'
import type { AgentListRow } from '../../agents/agent-list-rows'
import type { HomeBotRow } from '../bots/home-bot-rows'
import type { MobileSessionRouteParams } from '../../session/mobile-session-route'
import type { MobileHomeData } from '../use-mobile-home-data'
import type { HomeMenuPage } from './MobileHomeMenuPage'

/**
 * Home owns every computer's connection and reads. The menu drawer over a chat is another screen, so
 * Home lends it its data here, keeps reading while the drawer is open, and carries out what the
 * drawer picks once the drawer has taken the app back to it.
 */
export type HomeMenuIntent =
  | { kind: 'page'; page: HomeMenuPage }
  | { kind: 'chat'; row: AgentListRow }
  | { kind: 'bot'; row: HomeBotRow }
  /** A chat a sheet in the drawer opened: Home opens it, as the drawer leaves. */
  | { kind: 'session'; params: MobileSessionRouteParams }
  | { kind: 'new-chat' }
  | { kind: 'tasks' }

let data: MobileHomeData | null = null
// Screens showing Home's data now: the drawer, Settings › Usage.
let readers = 0
let intent: HomeMenuIntent | null = null
const dataListeners = new Set<() => void>()
const readerListeners = new Set<() => void>()

const notify = (listeners: Set<() => void>) => {
  for (const listener of listeners) {
    listener()
  }
}

/** Null once Home is gone, so a screen borrowing its data doesn't show it frozen. */
export function publishHomeMenuData(next: MobileHomeData | null): void {
  if (next !== data) {
    data = next
    notify(dataListeners)
  }
}

const readData = () => data
const subscribeData = (listener: () => void) => {
  dataListeners.add(listener)
  return () => {
    dataListeners.delete(listener)
  }
}

export function useHomeMenuData(): MobileHomeData | null {
  return useSyncExternalStore(subscribeData, readData, readData)
}

/** While the calling screen shows, Home keeps reading as if it were focused. */
export function useKeepHomeReading(): void {
  useEffect(() => {
    readers += 1
    notify(readerListeners)
    return () => {
      readers -= 1
      notify(readerListeners)
    }
  }, [])
}

const readKeptReading = () => readers > 0
const subscribeReaders = (listener: () => void) => {
  readerListeners.add(listener)
  return () => {
    readerListeners.delete(listener)
  }
}

/** A screen over Home shows Home's data, so Home reads as if it were focused while one does. */
export function useHomeKeptReading(): boolean {
  return useSyncExternalStore(subscribeReaders, readKeptReading, readKeptReading)
}

export function requestHomeMenuIntent(next: HomeMenuIntent): void {
  intent = next
}

/** The drawer's pick, once: Home takes it when it is focused again. */
export function takeHomeMenuIntent(): HomeMenuIntent | null {
  const taken = intent
  intent = null
  return taken
}
