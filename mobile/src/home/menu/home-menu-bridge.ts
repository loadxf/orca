import { useSyncExternalStore } from 'react'
import type { AgentListRow } from '../../agents/agent-list-rows'
import type { HomeBotRow } from '../bots/home-bot-rows'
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
  | { kind: 'new-chat' }

let data: MobileHomeData | null = null
let drawerOpen = false
let intent: HomeMenuIntent | null = null
const dataListeners = new Set<() => void>()
const drawerListeners = new Set<() => void>()

const notify = (listeners: Set<() => void>) => {
  for (const listener of listeners) {
    listener()
  }
}

export function publishHomeMenuData(next: MobileHomeData): void {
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

export function setHomeMenuDrawerOpen(open: boolean): void {
  if (open !== drawerOpen) {
    drawerOpen = open
    notify(drawerListeners)
  }
}

const readDrawerOpen = () => drawerOpen
const subscribeDrawer = (listener: () => void) => {
  drawerListeners.add(listener)
  return () => {
    drawerListeners.delete(listener)
  }
}

/** The drawer shows Home's data, so Home reads as if it were focused while the drawer is open. */
export function useHomeMenuDrawerOpen(): boolean {
  return useSyncExternalStore(subscribeDrawer, readDrawerOpen, readDrawerOpen)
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
