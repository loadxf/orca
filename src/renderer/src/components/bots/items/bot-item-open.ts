// Opening an item from outside the panel (a chat's item chip): that bot's Items tab shows it. The ask
// names its bot and is taken once, by that bot's panel, however often panels remount. A Needs you
// card's "answer in the box" leaves its words for the item's comment box, taken once when the item
// opens, however its card's place opens it.
import { useEffect, useSyncExternalStore } from 'react'
import { botRefKey, type BotRef } from '@/lib/bot-hosts'
import { useAppStore } from '@/store'

type Request = { bot: string; uid: string }

let request: Request | null = null
const listeners = new Set<() => void>()

function announce(): void {
  listeners.forEach((listener) => listener())
}

export function openBotItem(bot: BotRef, uid: string): void {
  request = { bot: botRefKey(bot), uid }
  useAppStore.getState().setRightSidebarTab('bot-activity')
  useAppStore.getState().setRightSidebarOpen(true)
  announce()
}

// An answer begun on a Needs you card outside the item (a chat or the list), for its comment box.
let answer: (Request & { words: string }) | null = null
const answerListeners = new Set<() => void>()

/** The item's comment box, once the item opens, answers its waiting question, `words` after its own. */
export function requestBotItemAnswer(bot: BotRef, uid: string, words: string): void {
  answer = { bot: botRefKey(bot), uid, words }
  answerListeners.forEach((listener) => listener())
}

function subscribeAnswer(listener: () => void): () => void {
  answerListeners.add(listener)
  return () => answerListeners.delete(listener)
}

/** The item's view takes a card's answer, once, and hands its words to `take`. */
export function useBotItemAnswerRequest(
  bot: BotRef,
  uid: string,
  take: ((words: string) => void) | null
): void {
  const pending = useSyncExternalStore(subscribeAnswer, () => answer)
  const key = botRefKey(bot)
  useEffect(() => {
    if (take && pending && pending.bot === key && pending.uid === uid && answer === pending) {
      answer = null
      take(pending.words)
    }
  }, [pending, key, uid, take])
}

/** Whether `bot`'s panel is about to open straight into one item instead of showing its Items list. */
export function hasPendingBotItemOpenRequest(bot: BotRef): boolean {
  return request !== null && request.bot === botRefKey(bot)
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Takes the ask for an item of `bot`, once, and hands its uid to `open`. */
export function useBotItemOpenRequest(bot: BotRef, open: (uid: string) => void): void {
  const pending = useSyncExternalStore(subscribe, () => request)
  const key = botRefKey(bot)
  useEffect(() => {
    if (pending && pending.bot === key && request === pending) {
      request = null
      announce()
      open(pending.uid)
    }
  }, [pending, key, open])
}
