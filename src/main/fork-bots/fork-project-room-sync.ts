// Keeps each project's room in step with its settings (plan 7): made when the project first has a bot,
// its members the project's assigned bots and its default answering bot the leader (the first assigned
// bot while there is none), and retired when the project has none. Retired, not deleted: Orca keeps a
// room whose last bot was deleted, with its history, until the owner deletes it, and a room emptied by
// unticking the last bot by mistake comes back whole when a bot is assigned again.
import { BOT_NAME_MAX_LENGTH } from '../../shared/bots/bot-record-schemas'
import type { BotGroup } from '../../shared/bots/bot-group'
import type { BotGroupRuntime } from '../bots/bot-group-runtime'
import type { ForkStore } from '../fork-store/fork-store'
import {
  onForkBotsChanged,
  onForkProjectsMayHaveChanged,
  notifyForkBotsChanged
} from './fork-bots-changed'
import { forkSettingsIfReady } from './fork-handover'
import { readAssignedBots, type ForkBotsHost } from './fork-project-bots'
import { readProjectHierarchySettings } from './fork-project-hierarchy'
import {
  deleteProjectRoom,
  noteProjectRoomMembers,
  readProjectRooms,
  writeProjectRoom
} from './fork-project-rooms'

/** The room's members, leader first, and the bot that answers the owner's posts. */
function wantedRoster(
  store: ForkStore,
  host: ForkBotsHost,
  projectId: string
): { botIds: string[]; answerer: string | null } {
  // A deleted project's room is retired, whatever its old settings say.
  if (!host.getProjects().some((project) => project.id === projectId)) {
    return { botIds: [], answerer: null }
  }
  const assigned = readAssignedBots(store, host, projectId)
  const { leaderBotId } = readProjectHierarchySettings(store, host, projectId)
  const botIds = leaderBotId
    ? [leaderBotId, ...assigned.filter((id) => id !== leaderBotId)]
    : assigned
  return { botIds, answerer: botIds[0] ?? null }
}

function rosterMatches(group: BotGroup, botIds: readonly string[], answerer: string | null) {
  const members = new Set(group.members.map((member) => member.botId))
  const answers =
    answerer === null
      ? group.replyMode.kind !== 'bot'
      : group.replyMode.kind === 'bot' && group.replyMode.botId === answerer
  return (
    members.size === botIds.length &&
    botIds.every((id) => members.has(id)) &&
    (group.remoteMembers?.length ?? 0) === 0 &&
    answers
  )
}

function roomName(host: ForkBotsHost, projectId: string): string {
  const project = host.getProjects().find((entry) => entry.id === projectId)
  const suffix = ' room'
  return `${(project?.displayName ?? 'Project').slice(0, BOT_NAME_MAX_LENGTH - suffix.length)}${suffix}`
}

async function syncProjectRoom(
  groups: BotGroupRuntime,
  store: ForkStore,
  host: ForkBotsHost,
  projectId: string,
  groupId: string | null
): Promise<void> {
  const group = groupId ? groups.store.list().find((entry) => entry.id === groupId) : undefined
  const { botIds, answerer } = wantedRoster(store, host, projectId)
  if (groupId && !group) {
    // The owner deleted the retired room; a new one is made when the project has bots again.
    deleteProjectRoom(store, projectId)
    notifyForkBotsChanged()
  }
  if (!group && botIds.length === 0) {
    return
  }
  if (!group) {
    const made = await groups.create({ name: roomName(host, projectId), botIds })
    writeProjectRoom(store, { projectId, groupId: made.id })
    notifyForkBotsChanged()
    return
  }
  if (rosterMatches(group, botIds, answerer)) {
    return
  }
  const replyMode: BotGroup['replyMode'] | undefined = answerer
    ? { kind: 'bot', botId: answerer }
    : undefined
  await groups.update({
    groupId: group.id,
    revision: group.revision,
    botIds,
    remoteBots: [],
    ...(replyMode ? { replyMode } : {})
  })
}

// One project's room is brought in step one pass at a time, so two passes never race to update the same
// group. Different projects do not wait on each other.
const projectChains = new Map<string, Promise<void>>()

function inProjectOrder(projectId: string, work: () => Promise<void>): Promise<void> {
  const result = (projectChains.get(projectId) ?? Promise.resolve()).then(work)
  const tail = result.catch(() => undefined)
  projectChains.set(projectId, tail)
  void tail.then(() => {
    if (projectChains.get(projectId) === tail) {
      projectChains.delete(projectId)
    }
  })
  return result
}

/** Brings one project's room in step with its settings now, and says if it could not. Unlike the
 *  background pass, a failure is the caller's: it must not report the room as updated. */
export function syncProjectRoomNow(groups: BotGroupRuntime, projectId: string): Promise<void> {
  const settings = forkSettingsIfReady(groups.runtime)
  if (!settings) {
    return Promise.reject(new Error('Project settings are not ready yet.'))
  }
  return syncInOrder(groups, settings.store, settings.catalog, projectId)
}

/** The room is read when its turn comes, so a pass that waited behind another sees the room that one made. */
function syncInOrder(
  groups: BotGroupRuntime,
  store: ForkStore,
  catalog: ForkBotsHost,
  projectId: string
): Promise<void> {
  return inProjectOrder(projectId, () => {
    const room = readProjectRooms(store).find((entry) => entry.projectId === projectId)
    return syncProjectRoom(groups, store, catalog, projectId, room?.groupId ?? null)
  })
}

/** Every project that has bots or a room, once. One project's failure does not stop the others. */
async function syncProjectRooms(groups: BotGroupRuntime): Promise<void> {
  const settings = forkSettingsIfReady(groups.runtime)
  if (!settings || !groups.runtime.bots.enabled()) {
    return
  }
  const { store, catalog } = settings
  const rooms = new Map(readProjectRooms(store).map((room) => [room.projectId, room.groupId]))
  const projectIds = new Set([
    ...rooms.keys(),
    ...catalog
      .getProjects()
      .map((project) => project.id)
      .filter((id) => readAssignedBots(store, catalog, id).length > 0)
  ])
  for (const projectId of projectIds) {
    try {
      await syncInOrder(groups, store, catalog, projectId)
    } catch (error) {
      console.warn('[fork-project-rooms] could not bring a project room in step', projectId, error)
    }
  }
}

let stopWatching: (() => void) | null = null

/** Brings every room in step now and after each change to the fork's bots settings. Changes that land
 *  while a pass runs are taken by one more pass after it. */
export function startForkProjectRooms(groups: BotGroupRuntime, isCurrent: () => boolean): void {
  let running: Promise<void> | null = null
  let again = false
  const run = (): void => {
    if (!isCurrent()) {
      return
    }
    if (running) {
      again = true
      return
    }
    running = syncProjectRooms(groups)
      .catch((error: unknown) => console.warn('[fork-project-rooms] sync failed', error))
      .finally(() => {
        running = null
        if (again) {
          again = false
          run()
        }
      })
  }
  // A repo change moves rooms only when it changes which projects there are.
  const projectIds = (): string | null =>
    forkSettingsIfReady(groups.runtime)
      ?.catalog.getProjects()
      .map((project) => project.id)
      .sort()
      .join(',') ?? null
  let projectsSeen = projectIds()
  const runIfProjectsChanged = (): void => {
    const now = projectIds()
    if (now !== null && now !== projectsSeen) {
      projectsSeen = now
      run()
    }
  }
  stopWatching?.()
  const stops = [onForkBotsChanged(run), onForkProjectsMayHaveChanged(runIfProjectsChanged)]
  stopWatching = () => stops.forEach((stop) => stop())
  noteProjectRoomMembers((sessionId) => {
    const found = groups.store.memberOf(sessionId)
    return found ? { groupId: found.group.id, botId: found.member.botId } : null
  })
  run()
}
