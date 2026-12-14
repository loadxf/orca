// Edits to a project's room from the group chat's member picker (plan 7). The room's members follow the
// project, so adding a bot here is adding it to the project: the same owner-only write Project
// Settings › Bots makes, after which the room catches up. Nothing removes a member or changes who
// answers; those stay with the project's settings. A rename goes through as for any group.
import type { z } from 'zod'
import type { BotGroup, BotGroupUpdate } from '../../shared/bots/bot-group'
import { BotFailureError } from '../../shared/bots/bot-failure-copy'
import { runtimeBotGroups } from '../bots/bot-group-runtime'
import type { RpcContext } from '../runtime/rpc/core'
import { forkCallerOf } from './fork-caller'
import { forkSettingsIfReady } from './fork-handover'
import { PROJECT_ROOM_FOLLOWS_SETTINGS } from './fork-project-room-guard'
import { readAssignedBots, setProjectBots } from './fork-project-bots'
import { settleProjectRooms } from './fork-project-room-sync'
import { readProjectRooms } from './fork-project-rooms'

export const PROJECT_ROOM_OTHER_COMPUTER =
  "A project's bots work on this computer only: bots on other computers cannot join it. Nothing was added."
export const PROJECT_ROOM_NOT_CAUGHT_UP =
  'The bots were added to the project, but its room has not caught up yet. Reopen the room in a moment.'

/** The update of a project's room, or null when the group is not one and the caller updates it as
 *  usual. Refuses what would remove a bot or change who answers. */
export async function forkProjectRoomUpdate(
  context: Pick<RpcContext, 'runtime' | 'caller'>,
  params: z.infer<typeof BotGroupUpdate>
): Promise<BotGroup | null> {
  const settings = forkSettingsIfReady(context.runtime)
  const room = settings
    ? readProjectRooms(settings.store).find((entry) => entry.groupId === params.groupId)
    : undefined
  if (!settings || !room) {
    return null
  }
  const groups = runtimeBotGroups(context.runtime)
  const group = groups.store.get(params.groupId)
  if (group.revision !== params.revision) {
    throw new BotFailureError('groupChanged')
  }
  if (params.replyMode !== undefined) {
    throw new Error(PROJECT_ROOM_FOLLOWS_SETTINGS)
  }
  if ((params.remoteBots?.length ?? 0) > 0) {
    throw new Error(PROJECT_ROOM_OTHER_COMPUTER)
  }
  const members = new Set(group.members.map((member) => member.botId))
  const picked = new Set(params.botIds ?? members)
  if ([...members].some((id) => !picked.has(id))) {
    throw new Error(PROJECT_ROOM_FOLLOWS_SETTINGS)
  }
  const added = [...picked].filter((id) => !members.has(id))
  if (added.length > 0) {
    // One write, so a refusal (not the owner, a full project, a bot that is not here) adds none.
    setProjectBots(settings.store, settings.catalog, forkCallerOf(context), {
      projectId: room.projectId,
      botIds: [...readAssignedBots(settings.store, settings.catalog, room.projectId), ...added]
    })
    await settleProjectRooms()
  }
  const current = groups.store.get(params.groupId)
  if (added.some((id) => !current.members.some((member) => member.botId === id))) {
    throw new Error(PROJECT_ROOM_NOT_CAUGHT_UP)
  }
  if (params.name !== undefined && params.name !== current.name) {
    return groups.update({ groupId: current.id, revision: current.revision, name: params.name })
  }
  return current
}
