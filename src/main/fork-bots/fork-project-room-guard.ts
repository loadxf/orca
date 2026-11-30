// A project's room follows the project (plan 7): the owner's own edits to it (its menu, its settings,
// the phone) may rename it, never change who is in it or who answers. A room with members is not
// deleted either; it is retired when the project has no bots. The group screens show these refusals
// as they are, so they carry no code.
import { runtimeBotGroups } from '../bots/bot-group-runtime'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { forkSettingsIfReady } from './fork-handover'
import { readProjectRooms } from './fork-project-rooms'

type RoomEdit =
  | { kind: 'update'; groupId: string; botIds?: unknown; remoteBots?: unknown; replyMode?: unknown }
  | { kind: 'delete'; groupId: string }

export function forkProjectRoomEdit(runtime: OrcaRuntimeService, edit: RoomEdit): void {
  const store = forkSettingsIfReady(runtime)?.store
  if (!store || !readProjectRooms(store).some((room) => room.groupId === edit.groupId)) {
    return
  }
  if (
    edit.kind === 'update' &&
    (edit.botIds !== undefined || edit.remoteBots !== undefined || edit.replyMode !== undefined)
  ) {
    throw new Error(
      "This is a project's room: its bots and who answers follow the project's settings (Project Settings, Bots)."
    )
  }
  if (edit.kind === 'delete' && runtimeBotGroups(runtime).store.get(edit.groupId).members.length) {
    throw new Error(
      "This is a project's room: it is retired when the project has no bots (Project Settings, Bots)."
    )
  }
}
