// Plan 8.1 (decision 8): each project's leader and who reports to whom there, over each bot's default
// line. Owner-only (decision 28). Orca refuses a loop within a project and a line to a bot not on it.
import {
  effectiveHierarchy,
  hierarchyLines,
  hierarchyLoop,
  type ForkHierarchy,
  type ForkHierarchyInput,
  type ForkReportsToOverride
} from '../../shared/fork-bots/fork-hierarchy'
import type { ForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { readAssignedBots, type ForkBotsHost } from './fork-project-bots'
import { assertForkOwner } from './fork-owner-only'

const PROJECT_HIERARCHY_KIND = 'project-hierarchy'
const BOT_REPORTS_TO_KIND = 'bot-reports-to'

export const HIERARCHY_LOOP = 'hierarchy_loop'
export const BOT_NOT_ON_PROJECT = 'bot_not_on_project'
export const REPORTS_TO_SELF = 'reports_to_self'
export const LEADER_REPORTS_TO_OWNER = 'leader_reports_to_owner'
export const BOT_NOT_FOUND = 'bot_not_found'

type StoredHierarchy = {
  leaderBotId: string | null
  reportsTo: Record<string, ForkReportsToOverride>
}

/** A project's override for one bot: another bot, no one, or back to the bot's default. */
export type ReportsToChoice = { botId: string } | 'none' | 'default'

function readStoredHierarchy(store: ForkStore, projectId: string): StoredHierarchy {
  const value = store.read(PROJECT_HIERARCHY_KIND, projectId)
  if (typeof value !== 'object' || value === null) {
    return { leaderBotId: null, reportsTo: {} }
  }
  const leaderBotId =
    'leaderBotId' in value && typeof value.leaderBotId === 'string' ? value.leaderBotId : null
  const reportsTo: Record<string, ForkReportsToOverride> = {}
  if ('reportsTo' in value && typeof value.reportsTo === 'object' && value.reportsTo !== null) {
    for (const [botId, to] of Object.entries(value.reportsTo)) {
      if (typeof to === 'string' || to === null) {
        reportsTo[botId] = to
      }
    }
  }
  return { leaderBotId, reportsTo }
}

function writeStoredHierarchy(store: ForkStore, projectId: string, next: StoredHierarchy): void {
  if (next.leaderBotId === null && Object.keys(next.reportsTo).length === 0) {
    store.delete(PROJECT_HIERARCHY_KIND, projectId)
  } else {
    store.write(PROJECT_HIERARCHY_KIND, projectId, next, projectId)
  }
  notifyForkBotsChanged()
}

/** Every live bot's default line, by bot id. */
export function readBotReportsTo(store: ForkStore, host: ForkBotsHost): Record<string, string> {
  const live = new Set(host.getBots().map((bot) => bot.id))
  const defaults: Record<string, string> = {}
  for (const record of store.list(BOT_REPORTS_TO_KIND)) {
    const { value } = record
    const to =
      typeof value === 'object' && value !== null && 'reportsTo' in value ? value.reportsTo : null
    if (typeof to === 'string' && live.has(record.key) && live.has(to)) {
      defaults[record.key] = to
    }
  }
  return defaults
}

/** The project's leader and overrides as stored, kept to the bots on it now. */
export function readProjectHierarchySettings(
  store: ForkStore,
  host: ForkBotsHost,
  projectId: string
): StoredHierarchy {
  const onProject = new Set(readAssignedBots(store, host, projectId))
  const stored = readStoredHierarchy(store, projectId)
  return {
    leaderBotId:
      stored.leaderBotId !== null && onProject.has(stored.leaderBotId) ? stored.leaderBotId : null,
    reportsTo: Object.fromEntries(
      Object.entries(stored.reportsTo).filter(([botId]) => onProject.has(botId))
    )
  }
}

function hierarchyInput(
  store: ForkStore,
  host: ForkBotsHost,
  projectId: string
): ForkHierarchyInput {
  const { leaderBotId, reportsTo } = readProjectHierarchySettings(store, host, projectId)
  return {
    botIds: readAssignedBots(store, host, projectId),
    leaderBotId,
    overrides: reportsTo,
    defaults: readBotReportsTo(store, host)
  }
}

/** Who leads the project and who reports to whom there, as bots are told. */
export function readProjectHierarchy(
  store: ForkStore,
  host: ForkBotsHost,
  projectId: string
): ForkHierarchy {
  return effectiveHierarchy(hierarchyInput(store, host, projectId))
}

function refuseLoop(input: ForkHierarchyInput, names: (botId: string) => string, where: string) {
  const loop = hierarchyLoop(hierarchyLines(input))
  if (loop) {
    const path = [...loop, loop[0]!].map(names).join(' → ')
    throw new Error(`${HIERARCHY_LOOP}: that makes a loop ${where}: ${path}.`)
  }
}

function botNamer(host: ForkBotsHost): (botId: string) => string {
  const bots = host.getBots()
  return (botId) => bots.find((entry) => entry.id === botId)?.name ?? botId
}

function assertOnProject(onProject: readonly string[], botId: string, role: string): void {
  if (!onProject.includes(botId)) {
    throw new Error(`${BOT_NOT_ON_PROJECT}: ${role} must be one of the project's assigned bots.`)
  }
}

export function setProjectLeader(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  args: { projectId: string; botId: string | null }
): void {
  assertForkOwner(caller, "a project's leader")
  const input = hierarchyInput(store, host, args.projectId)
  if (args.botId !== null) {
    assertOnProject(input.botIds, args.botId, 'The leader')
  }
  // The old leader's own line comes back with the change, and may close a new loop.
  if (!hierarchyLoop(hierarchyLines(input))) {
    refuseLoop({ ...input, leaderBotId: args.botId }, botNamer(host), 'on this project')
  }
  const stored = readStoredHierarchy(store, args.projectId)
  writeStoredHierarchy(store, args.projectId, { ...stored, leaderBotId: args.botId })
}

export function setProjectReportsTo(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  args: { projectId: string; botId: string; reportsTo: ReportsToChoice }
): void {
  assertForkOwner(caller, "a project's reporting lines")
  const input = hierarchyInput(store, host, args.projectId)
  assertOnProject(input.botIds, args.botId, 'The bot')
  const stored = readStoredHierarchy(store, args.projectId)
  const reportsTo = { ...stored.reportsTo }
  if (args.reportsTo === 'default') {
    delete reportsTo[args.botId]
  } else {
    const to = args.reportsTo === 'none' ? null : args.reportsTo.botId
    if (to !== null) {
      if (to === args.botId) {
        throw new Error(`${REPORTS_TO_SELF}: a bot cannot report to itself.`)
      }
      if (args.botId === input.leaderBotId) {
        throw new Error(`${LEADER_REPORTS_TO_OWNER}: the leader reports to you.`)
      }
      assertOnProject(input.botIds, to, 'The bot it reports to')
    }
    reportsTo[args.botId] = to
  }
  refuseLoop({ ...input, overrides: reportsTo }, botNamer(host), 'on this project')
  writeStoredHierarchy(store, args.projectId, { ...stored, reportsTo })
}

/** A bot's default line, used on every project that does not override it. */
export function setBotReportsTo(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  args: { botId: string; reportsTo: string | null }
): void {
  assertForkOwner(caller, "a bot's reporting line")
  const live = new Set(host.getBots().map((bot) => bot.id))
  if (!live.has(args.botId) || (args.reportsTo !== null && !live.has(args.reportsTo))) {
    throw new Error(`${BOT_NOT_FOUND}: only this computer's bots have reporting lines.`)
  }
  if (args.reportsTo === args.botId) {
    throw new Error(`${REPORTS_TO_SELF}: a bot cannot report to itself.`)
  }
  const defaults = { ...readBotReportsTo(store, host) }
  if (args.reportsTo === null) {
    delete defaults[args.botId]
  } else {
    defaults[args.botId] = args.reportsTo
  }
  const names = botNamer(host)
  for (const project of host.getProjects()) {
    const input = hierarchyInput(store, host, project.id)
    if (input.botIds.includes(args.botId)) {
      refuseLoop({ ...input, defaults }, names, `on ${project.displayName}`)
    }
  }
  // Among the defaults too, so a loop never waits for two bots to share a project.
  refuseLoop(
    { botIds: [...live], leaderBotId: null, overrides: {}, defaults },
    names,
    'among the bots’ default lines'
  )
  if (args.reportsTo === null) {
    store.delete(BOT_REPORTS_TO_KIND, args.botId)
  } else {
    store.write(BOT_REPORTS_TO_KIND, args.botId, { reportsTo: args.reportsTo })
  }
  notifyForkBotsChanged()
}
