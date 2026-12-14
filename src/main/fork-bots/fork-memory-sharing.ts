// Who may read a bot's memory and chats (plan 9.1-9.3): the owner always; a bot's chat or agent by the
// two bots' sharing settings, which must let each other in (two-way), so a blanket "all bots" or "same
// project" never opens a bot set to "no bots" (decision 26). Blanket settings follow the projects' bots
// as assigned now. One function answers for every command that reads another bot's memory or chats.
import {
  DEFAULT_MEMORY_SHARING,
  type ForkMemorySharing,
  type ForkMemorySharingMode
} from '../../shared/fork-bots/fork-memory-sharing-types'
import {
  planMemorySharingChange,
  planProjectMemoryShortcut
} from '../../shared/fork-bots/fork-memory-sharing-plan'
import type { ForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { assertForkOwner } from './fork-owner-only'
import { BOT_NOT_FOUND } from './fork-project-hierarchy'
import { readAssignedBots, readBotProjectIds, type ForkBotsHost } from './fork-project-bots'
import { isAssistantBot } from '../fork-assistant/assistant-mark'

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

/** The bot's setting as stored; a bot with none set shares with all bots. Its chosen projects are
 *  kept as the record's project names, so they follow Orca's project id changes. */
export function readBotMemorySharing(store: ForkStore, botId: string): ForkMemorySharing {
  const value = store.read(MEMORY_SHARING_KIND, botId)
  if (typeof value !== 'object' || value === null || !('mode' in value) || !isMode(value.mode)) {
    return DEFAULT_MEMORY_SHARING
  }
  return {
    mode: value.mode,
    bots: 'bots' in value ? strings(value.bots) : [],
    projects:
      store.readNames(MEMORY_SHARING_KIND, botId) ??
      ('projects' in value ? strings(value.projects) : [])
  }
}

function writeBotMemorySharing(store: ForkStore, botId: string, sharing: ForkMemorySharing): void {
  const { mode, bots, projects } = sharing
  store.write(MEMORY_SHARING_KIND, botId, { mode, bots }, null, projects)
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

/** Whether the caller may read `botId`'s memory and chats. A caller that proved no bot could be any
 *  bot's chat or agent that left its token out, so it reads only a bot that shares with every bot and
 *  that every bot's agent may read. */
export function forkMayReadBot(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  botId: string
): boolean {
  // Decision 35: no bot reads the assistant, whatever its sharing setting says; it reads itself.
  if (caller.kind !== 'owner' && isAssistantBot(botId, store)) {
    return caller.kind === 'bot' && caller.botId === botId
  }
  // Decision A3 (plan 8, A36): the assistant's own chats read every bot, a "no bots" one included.
  if (caller.kind === 'bot' && !caller.agent && isAssistantBot(caller.botId, store)) {
    return true
  }
  switch (caller.kind) {
    case 'owner':
      return true
    case 'unknown':
      return (
        readBotMemorySharing(store, botId).mode === 'all' &&
        host
          .getBots()
          .every(({ id }) =>
            forkMayReadBot(
              store,
              host,
              { kind: 'bot', botId: id, sessionId: '', agent: true },
              botId
            )
          )
      )
    case 'bot':
      // An agent reads through its bot, and only while the bot shares with the agents it starts.
      return (
        (!caller.agent || readBotMemoryAgentsOn(store, caller.botId)) &&
        botsShareMemory(store, host, caller.botId, botId)
      )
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

/** Every live bot's stored setting; a bot with none (all bots) is absent. */
export function readAllBotMemorySharing(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>
): Record<string, ForkMemorySharing> {
  const live = new Set(host.getBots().map((bot) => bot.id))
  const all: Record<string, ForkMemorySharing> = {}
  for (const record of store.list(MEMORY_SHARING_KIND)) {
    if (live.has(record.key)) {
      all[record.key] = readBotMemorySharing(store, record.key)
    }
  }
  return all
}

const MEMORY_AGENTS_OFF_KIND = 'bot-memory-agents-off'

/** "Share with the agents I start" (plan 9.1): on unless the owner switched it off. */
export function readBotMemoryAgentsOn(store: ForkStore, botId: string): boolean {
  return store.read(MEMORY_AGENTS_OFF_KIND, botId) === undefined
}

export function readAllBotMemoryAgentsOff(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>
): string[] {
  const live = new Set(host.getBots().map((bot) => bot.id))
  return store
    .list(MEMORY_AGENTS_OFF_KIND)
    .map((record) => record.key)
    .filter((botId) => live.has(botId))
}

export function setBotMemoryAgents(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>,
  caller: ForkCaller,
  args: { botId: string; on: boolean }
): void {
  assertForkOwner(caller, "a bot's memory sharing")
  if (!host.getBots().some((bot) => bot.id === args.botId)) {
    throw new Error(`${BOT_NOT_FOUND}: there is no such bot on this computer.`)
  }
  if (args.on) {
    store.delete(MEMORY_AGENTS_OFF_KIND, args.botId)
  } else {
    store.write(MEMORY_AGENTS_OFF_KIND, args.botId, { off: true })
  }
  notifyForkBotsChanged()
}

export const FORK_PROJECT_NOT_FOUND = 'project_not_found'

/** Decision 12: only the owner changes a bot's memory sharing. Writes every bot the sync rules
 *  change (fork-memory-sharing-plan.ts). */
export function setBotMemorySharing(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  args: ForkMemorySharing & { botId: string }
): void {
  assertForkOwner(caller, "a bot's memory sharing")
  const liveBots = host.getBots().map((bot) => bot.id)
  if (!liveBots.includes(args.botId)) {
    throw new Error(`${BOT_NOT_FOUND}: there is no such bot on this computer.`)
  }
  const projects = new Set(host.getProjects().map((project) => project.id))
  if (args.projects.some((projectId) => !projects.has(projectId))) {
    throw new Error(`${FORK_PROJECT_NOT_FOUND}: one of the chosen projects no longer exists.`)
  }
  const plan = planMemorySharingChange({
    botId: args.botId,
    next: { mode: args.mode, bots: args.bots, projects: args.projects },
    current: (botId) => readBotMemorySharing(store, botId),
    liveBots
  })
  for (const [botId, sharing] of plan) {
    writeBotMemorySharing(store, botId, sharing)
  }
  notifyForkBotsChanged()
}

/** Plan 5.2: a bot a bot proposed starts on "no bots", so a bot cannot reach memory it may not read
 *  by having a new bot made with the default. Only the owner opens it later. */
export async function startBotWithNoSharing(store: ForkStore, botId: string): Promise<void> {
  writeBotMemorySharing(store, botId, { mode: 'none', bots: [], projects: [] })
  // A bot must never be discoverable without its restriction, even after an interrupted creation.
  await store.flush()
}

/** The project's memory shortcut (plan 6.2), owner-only: it writes each assigned bot's own setting. */
export function setProjectMemorySharing(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  args: { projectId: string; on: boolean }
): void {
  assertForkOwner(caller, "a project's memory sharing")
  if (!host.getProjects().some((project) => project.id === args.projectId)) {
    throw new Error(`${FORK_PROJECT_NOT_FOUND}: there is no such project.`)
  }
  const { plan } = planProjectMemoryShortcut({
    projectId: args.projectId,
    botIds: readAssignedBots(store, host, args.projectId),
    current: (botId) => readBotMemorySharing(store, botId),
    on: args.on
  })
  for (const [botId, sharing] of plan) {
    writeBotMemorySharing(store, botId, sharing)
  }
  notifyForkBotsChanged()
}
