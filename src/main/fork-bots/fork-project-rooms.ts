// Plan 7 (decision 17): each project with bots has one shared room, an Orca bot group. Its link to the
// project lives here, since the group's own record has no place for it. Members and the default
// answering bot follow the project's settings (fork-project-room-sync).
import type { ForkProjectRoom } from '../../shared/fork-bots/fork-project-room-types'
import type { ForkStore } from '../fork-store/fork-store'

const PROJECT_ROOM_KIND = 'project-room'

export function readProjectRooms(store: ForkStore): ForkProjectRoom[] {
  return store.list(PROJECT_ROOM_KIND).flatMap((record) => {
    const { value } = record
    const groupId =
      typeof value === 'object' && value !== null && 'groupId' in value ? value.groupId : null
    return typeof groupId === 'string' && record.projectId
      ? [{ projectId: record.projectId, groupId }]
      : []
  })
}

export function writeProjectRoom(store: ForkStore, room: ForkProjectRoom): void {
  store.write(PROJECT_ROOM_KIND, room.projectId, { groupId: room.groupId }, room.projectId)
}

export function deleteProjectRoom(store: ForkStore, projectId: string): void {
  store.delete(PROJECT_ROOM_KIND, projectId)
}
