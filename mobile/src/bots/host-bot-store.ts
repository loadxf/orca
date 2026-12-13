import { useSyncExternalStore } from 'react'
import type { BotRowStatus } from '../../../src/shared/bots/bot-row-status'
import type { ConnectorCloudStatus } from '../../../src/shared/bots/connector-cloud-status'
import type { PhoneBot } from './host-bots-operations'

// Every screen reads a host's bots from here, so the list, a link and a bot's sheet show one answer.
type HostBotsEntry = {
  bots: readonly PhoneBot[]
  hideBotCreated: boolean
  /** The status the host list rolled up for each bot, which its header shows too. */
  statusByBotId: ReadonlyMap<string, BotRowStatus>
  /** Each bot's Needs you items that aren't stale, by bot id; empty from an older host. */
  needsYou: Readonly<Record<string, number>>
  /** This host's Orca Cloud link. A list that omits it clears a status kept from an older read. */
  connectorStatus?: ConnectorCloudStatus
  /** Its Orca Cloud answers an event in that event's thread; false from an older host. */
  threadReplies: boolean
}

const entries = new Map<string, HostBotsEntry>()
const listeners = new Set<() => void>()
// Counts list reads sent and edit replies taken, so a read sent before an edit can't put the older record back.
let sequence = 0
const edits = new Map<string, Map<string, { bot: PhoneBot; at: number }>>()

/** Taken as a host's list read is sent; that read's publish passes it back. */
export function hostBotsReadMark(): number {
  return ++sequence
}

function notify(): void {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function publishHostBots(
  key: string,
  read: Pick<HostBotsEntry, 'bots' | 'hideBotCreated'> &
    Partial<Pick<HostBotsEntry, 'needsYou' | 'connectorStatus' | 'threadReplies'>>,
  /** The read's `hostBotsReadMark`; an edit reply taken after it keeps that bot's record. */
  sentAt?: number
): void {
  const { bots, hideBotCreated, needsYou = {}, connectorStatus, threadReplies = false } = read
  const edited = sentAt === undefined ? undefined : edits.get(key)
  entries.set(key, {
    bots:
      edited && sentAt !== undefined
        ? bots.map((bot) => {
            const edit = edited.get(bot.id)
            return edit && edit.at > sentAt ? edit.bot : bot
          })
        : bots,
    hideBotCreated,
    needsYou,
    connectorStatus,
    threadReplies,
    statusByBotId: entries.get(key)?.statusByBotId ?? new Map()
  })
  notify()
}

/** Takes a host's reply to an edit, so every screen shows it before the next read. */
export function publishHostBot(key: string, bot: PhoneBot): void {
  const keyEdits = edits.get(key) ?? new Map<string, { bot: PhoneBot; at: number }>()
  edits.set(key, keyEdits.set(bot.id, { bot, at: ++sequence }))
  const entry = entries.get(key)
  if (!entry) {
    return
  }
  entries.set(key, {
    ...entry,
    bots: entry.bots.map((current) => (current.id === bot.id ? bot : current))
  })
  notify()
}

export function publishHostBotStatuses(
  key: string,
  statusByBotId: ReadonlyMap<string, BotRowStatus>
): void {
  const entry = entries.get(key)
  const previous = entry?.statusByBotId
  if (
    !entry ||
    (previous?.size === statusByBotId.size &&
      [...statusByBotId].every(([botId, status]) => previous.get(botId) === status))
  ) {
    return
  }
  entries.set(key, { ...entry, statusByBotId })
  notify()
}

export function useHostBotsEntry(key: string | null): HostBotsEntry | null {
  return useSyncExternalStore(
    subscribe,
    () => (key ? (entries.get(key) ?? null) : null),
    () => null
  )
}

function botById(botId: string): PhoneBot | null {
  for (const entry of entries.values()) {
    const bot = entry.bots.find((candidate) => candidate.id === botId)
    if (bot) {
      return bot
    }
  }
  return null
}

/** A bot by id from whichever host listed it; null until a list holding it has been read. */
export function useHostBotById(botId: string): PhoneBot | null {
  return useSyncExternalStore(
    subscribe,
    () => botById(botId),
    () => null
  )
}

/** The newest record, from the host `key` names, of a bot a screen holds its own copy of. Every list read
 *  and edit reply lands here, while Home's and Recents' reads refresh only on their own notices, so a row
 *  drawn from their copy shows the picture and color Settings shows. Only its own host's list counts: a
 *  relayed twin or a same-id bot on another computer is a different record. Unread, it keeps its copy. */
export function newestListedBot<T extends { id: string }>(key: string, bot: T): T | PhoneBot {
  return entries.get(key)?.bots.find((candidate) => candidate.id === bot.id) ?? bot
}

export function useNewestListedBot<T extends { id: string }>(key: string, bot: T): T | PhoneBot {
  return useSyncExternalStore(
    subscribe,
    () => newestListedBot(key, bot),
    () => bot
  )
}

const NO_BOTS: readonly PhoneBot[] = []

function botsListing(botId: string): readonly PhoneBot[] {
  for (const entry of entries.values()) {
    if (entry.bots.some((candidate) => candidate.id === botId)) {
      return entry.bots
    }
  }
  return NO_BOTS
}

/** Every bot on the computer that lists this one; empty until a list holding it has been read. */
export function useHostBotsListing(botId: string): readonly PhoneBot[] {
  return useSyncExternalStore(
    subscribe,
    () => botsListing(botId),
    () => NO_BOTS
  )
}

function statusOf(botId: string): BotRowStatus | null {
  for (const entry of entries.values()) {
    const status = entry.statusByBotId.get(botId)
    if (status) {
      return status
    }
  }
  return null
}

/** A bot's rolled-up row status from whichever host listed it; null until a list has drawn it. */
export function useHostBotStatus(botId: string): BotRowStatus | null {
  return useSyncExternalStore(
    subscribe,
    () => statusOf(botId),
    () => null
  )
}
