// The bots assigned to each project (plan 6.2), set only by the owner (decision 28). Local bots only,
// on projects whose computer is this one (decision 29); at most the room's 32.
import { MAX_PROJECT_BOTS } from '../../shared/fork-bots/fork-bots-settings-types'
import type { ForkStore } from '../fork-store/fork-store'
import type { ProjectCatalog } from './bot-chat-projects'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { projectBotsRunHere } from './fork-computers'
import { assertForkOwner } from './fork-owner-only'

const PROJECT_BOTS_KIND = 'project-bots'

export const PROJECT_BOTS_FULL = 'project_bots_full'
export const PROJECT_NOT_ON_THIS_COMPUTER = 'project_not_on_this_computer'
export const BOT_NOT_ON_THIS_COMPUTER = 'bot_not_on_this_computer'

/** The projects and this computer's bots. */
export type ForkBotsHost = ProjectCatalog & {
  getBots(): readonly { id: string; name?: string }[]
}

/** The assigned bot ids as stored, including any since deleted. */
export function readProjectBotIds(store: ForkStore, projectId: string): string[] {
  const value = store.read(PROJECT_BOTS_KIND, projectId)
  if (typeof value !== 'object' || value === null || !('botIds' in value)) {
    return []
  }
  return Array.isArray(value.botIds)
    ? value.botIds.filter((id): id is string => typeof id === 'string')
    : []
}

/** The project's bots that exist on this computer now; none while the project's computer is another. */
export function readAssignedBots(
  store: ForkStore,
  host: ForkBotsHost,
  projectId: string
): string[] {
  if (!projectBotsRunHere(store, host, projectId)) {
    return []
  }
  const live = new Set(host.getBots().map((bot) => bot.id))
  return readProjectBotIds(store, projectId).filter((id) => live.has(id))
}

export function setProjectBots(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  args: { projectId: string; botIds: readonly string[] }
): void {
  assertForkOwner(caller, "a project's assigned bots")
  const botIds = [...new Set(args.botIds)]
  if (botIds.length === 0) {
    store.delete(PROJECT_BOTS_KIND, args.projectId)
    notifyForkBotsChanged()
    return
  }
  if (botIds.length > MAX_PROJECT_BOTS) {
    throw new Error(`${PROJECT_BOTS_FULL}: a project holds at most ${MAX_PROJECT_BOTS} bots.`)
  }
  if (!projectBotsRunHere(store, host, args.projectId)) {
    throw new Error(`${PROJECT_NOT_ON_THIS_COMPUTER}: bots work only on projects on this computer.`)
  }
  const live = new Set(host.getBots().map((bot) => bot.id))
  if (!botIds.every((id) => live.has(id))) {
    throw new Error(`${BOT_NOT_ON_THIS_COMPUTER}: only this computer's bots can be assigned.`)
  }
  store.write(PROJECT_BOTS_KIND, args.projectId, { botIds }, args.projectId)
  notifyForkBotsChanged()
}

/** The projects the bot is assigned to, among those whose bots work here. */
export function readBotProjectIds(store: ForkStore, host: ForkBotsHost, botId: string): string[] {
  return host
    .getProjects()
    .filter((project) => readAssignedBots(store, host, project.id).includes(botId))
    .map((project) => project.id)
}

/** Assigns or unassigns one bot on one project: the same list the project's settings edit. */
export function setBotProject(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  args: { botId: string; projectId: string; assigned: boolean }
): void {
  assertForkOwner(caller, "a bot's projects")
  const live = new Set(host.getBots().map((bot) => bot.id))
  const others = readProjectBotIds(store, args.projectId).filter(
    (id) => id !== args.botId && live.has(id)
  )
  setProjectBots(store, host, caller, {
    projectId: args.projectId,
    botIds: args.assigned ? [...others, args.botId] : others
  })
}
