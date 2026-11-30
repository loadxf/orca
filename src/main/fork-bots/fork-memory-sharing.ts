// Who may read a bot's memory and chats (plan 9.1-9.3): the owner always; a bot's chat or agent by the
// two bots' sharing settings, which must let each other in (two-way), so a blanket "all bots" or "same
// project" never opens a bot set to "no bots" (decision 26). Blanket settings follow the projects' bots
// as assigned now. One function answers for every command that reads another bot's memory or chats.
import {
  DEFAULT_MEMORY_SHARING,
  type ForkMemorySharing,
  type ForkMemorySharingMode
} from '../../shared/fork-bots/fork-memory-sharing-types'
import type { ForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { readAssignedBots, readBotProjectIds, type ForkBotsHost } from './fork-project-bots'

export const MEMORY_SHARING_KIND = 'bot-memory-sharing'
export const FORK_MEMORY_NOT_SHARED = 'fork_memory_not_shared'

const MODES: readonly ForkMemorySharingMode[] = ['all', 'chosen', 'project', 'none']

function isMode(value: unknown): value is ForkMemorySharingMode {
  return MODES.some((mode) => mode === value)
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

/** The bot's setting as stored; a bot with none set shares with all bots. */
export function readBotMemorySharing(store: ForkStore, botId: string): ForkMemorySharing {
  const value = store.read(MEMORY_SHARING_KIND, botId)
  if (typeof value !== 'object' || value === null || !('mode' in value) || !isMode(value.mode)) {
    return DEFAULT_MEMORY_SHARING
  }
  return {
    mode: value.mode,
    bots: 'bots' in value ? strings(value.bots) : [],
    projects: 'projects' in value ? strings(value.projects) : []
  }
}

/** Whether `from`'s own setting lets `to` in. */
function lets(store: ForkStore, host: ForkBotsHost, from: string, to: string): boolean {
  const sharing = readBotMemorySharing(store, from)
  switch (sharing.mode) {
    case 'none':
      return false
    case 'all':
      return true
    case 'project': {
      if (sharing.bots.includes(to)) {
        return true
      }
      const mine = new Set(readBotProjectIds(store, host, from))
      return readBotProjectIds(store, host, to).some((projectId) => mine.has(projectId))
    }
    case 'chosen':
      return (
        sharing.bots.includes(to) ||
        sharing.projects.some((projectId) => readAssignedBots(store, host, projectId).includes(to))
      )
  }
}

/** Two bots read each other's memory only when each one's setting lets the other in. */
export function botsShareMemory(
  store: ForkStore,
  host: ForkBotsHost,
  a: string,
  b: string
): boolean {
  return a === b || (lets(store, host, a, b) && lets(store, host, b, a))
}

/** Whether the caller may read `botId`'s memory and chats. A caller that proved no bot reads only a
 *  bot that shares with every bot. */
export function forkMayReadBot(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  botId: string
): boolean {
  switch (caller.kind) {
    case 'owner':
      return true
    case 'unknown':
      return readBotMemorySharing(store, botId).mode === 'all'
    case 'bot':
      return botsShareMemory(store, host, caller.botId, botId)
  }
}

export function assertForkMayReadBot(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  botId: string
): void {
  if (!forkMayReadBot(store, host, caller, botId)) {
    throw new Error(
      `${FORK_MEMORY_NOT_SHARED}: that bot's memory and chats are not shared with this bot. Only the owner changes memory sharing, in the Orca app.`
    )
  }
}
