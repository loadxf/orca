// A project's room follows the project (plan 7): the owner's own edits to it (its menu, its settings,
// the phone) may rename it, never change who answers. Bots may be added to it from the group picker,
// which adds them to the project (fork-project-room-update); nothing removes them here. A room with
// members is not deleted either; it is retired when the project has no bots. The group screens show
// these refusals as they are, so they carry no code.
import { runtimeBotGroups } from '../bots/bot-group-runtime'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { forkSettingsIfReady } from './fork-handover'
import { readProjectRooms } from './fork-project-rooms'

export const PROJECT_ROOM_FOLLOWS_SETTINGS =
  "This is a project's room: its bots and who answers follow the project's settings (Project Settings, Bots)."

export function forkProjectRoomDelete(runtime: OrcaRuntimeService, groupId: string): void {
  const store = forkSettingsIfReady(runtime)?.store
  if (!store || !readProjectRooms(store).some((room) => room.groupId === groupId)) {
    return
  }
  if (runtimeBotGroups(runtime).store.get(groupId).members.length) {
    throw new Error(
      "This is a project's room: it is retired when the project has no bots (Project Settings, Bots)."
    )
  }
}
