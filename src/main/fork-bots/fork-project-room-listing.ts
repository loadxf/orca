// A project's room is listed with the project it belongs to, so every client of this host (desktop,
// paired web window, phone) shows a room's add-only controls from what the host says, not from what
// it can guess about the group.
import type { BotGroup } from '../../shared/bots/bot-group'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { forkSettingsIfReady } from './fork-handover'
import { readProjectRooms } from './fork-project-rooms'

export function withProjectRooms(runtime: OrcaRuntimeService, groups: BotGroup[]): BotGroup[] {
  const settings = forkSettingsIfReady(runtime)
  if (!settings) {
    return groups
  }
  const rooms = new Map(readProjectRooms(settings.store).map((room) => [room.groupId, room]))
  const projects = new Map(settings.catalog.getProjects().map((project) => [project.id, project]))
  return groups.map((group) => {
    const room = rooms.get(group.id)
    return room
      ? {
          ...group,
          projectRoom: {
            projectId: room.projectId,
            projectName: projects.get(room.projectId)?.displayName ?? ''
          }
        }
      : group
  })
}
