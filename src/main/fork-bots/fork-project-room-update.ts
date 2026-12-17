// Edits to a project's room from the group chat's member picker (plan 7). The room's members follow the
// project, so adding a bot here is adding it to the project: the owner-only write Project Settings ›
// Bots makes, applied to the assignment the host holds now. Nothing removes a member or changes who
// answers; those stay with the project's settings. A rename goes through as for any group.
//
// The picker's draft is judged against the revision it was made from: a room that changed since is
// refused, so a bot removed in Settings is never put back by an older draft. A success means the
// assignment is on disk and the room holds the bots; anything less is said as what did happen.
import type { z } from 'zod'
import type { BotGroup, BotGroupUpdate } from '../../shared/bots/bot-group'
import { BotFailureError } from '../../shared/bots/bot-failure-copy'
import { runtimeBotGroups } from '../bots/bot-group-runtime'
import type { RpcContext } from '../runtime/rpc/core'
import { forkCallerOf } from './fork-caller'
import { forkSettingsIfReady } from './fork-handover'
import { PROJECT_ROOM_FOLLOWS_SETTINGS } from './fork-project-room-guard'
import { addProjectBots, planProjectBotsAdd, readAssignedBots } from './fork-project-bots'
import { syncProjectRoomNow } from './fork-project-room-sync'
import { withProjectRooms } from './fork-project-room-listing'
import { projectRoomOf } from './fork-project-rooms'

export const PROJECT_ROOM_OTHER_COMPUTER =
  "A project's bots work on this computer only: bots on other computers cannot join it. Nothing was added."

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/** What did happen before the step that failed, so the person is never told less than the truth. */
function partial(renamed: string | null, text: string): Error {
  return new Error(renamed ? `The room was renamed to “${renamed}”, but ${text}` : text)
}

/** The update of a project's room, or null when the group is not one and the caller updates it as
 *  usual. Refuses what would remove a bot or change who answers. */
export async function forkProjectRoomUpdate(
  context: Pick<RpcContext, 'runtime' | 'caller'>,
  params: z.infer<typeof BotGroupUpdate>,
  beforeEffect?: () => void
): Promise<BotGroup | null> {
  const settings = forkSettingsIfReady(context.runtime)
  const room = settings ? projectRoomOf(settings.store, params.groupId) : null
  if (!settings || !room) {
    return null
  }
  const { store, catalog } = settings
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
  const caller = forkCallerOf(context)
  // Everything the add can be refused for is found before anything changes.
  if (added.length > 0) {
    planProjectBotsAdd(store, catalog, caller, { projectId: room.projectId, botIds: added })
  }
  let renamed: string | null = null
  if (params.name !== undefined && params.name !== group.name) {
    // At the revision the person saw: a rename made meanwhile is refused, not overwritten.
    await groups.update(
      { groupId: group.id, revision: group.revision, name: params.name },
      beforeEffect
    )
    renamed = params.name
  }
  if (added.length > 0) {
    beforeEffect?.()
    try {
      addProjectBots(store, catalog, caller, { projectId: room.projectId, botIds: added })
      await store.flush()
    } catch (error) {
      throw partial(
        renamed,
        `the bots could not be saved to the project (${errorText(error)}). Check Project Settings, under Bots, before trying again.`
      )
    }
    try {
      await syncProjectRoomNow(groups, room.projectId)
    } catch (error) {
      throw partial(
        renamed,
        `the bots are in the project but the room could not be updated (${errorText(error)}). Try again to finish the room.`
      )
    }
    const assigned = readAssignedBots(store, catalog, room.projectId)
    const lost = added.filter((id) => !assigned.includes(id))
    if (lost.length > 0) {
      throw partial(
        renamed,
        'the project’s bots were changed again in Project Settings, so not every bot you picked is in the project now.'
      )
    }
    const now = groups.store.get(group.id)
    if (added.some((id) => !now.members.some((member) => member.botId === id))) {
      throw partial(
        renamed,
        'the bots are in the project but the room has not taken them yet. Try again to finish the room.'
      )
    }
  }
  return withProjectRooms(context.runtime, [groups.store.get(group.id)])[0]
}
