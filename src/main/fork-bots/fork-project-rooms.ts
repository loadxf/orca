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

/** The project a group is the room of, or null for any other group. */
export function projectRoomOf(store: ForkStore, groupId: string): ForkProjectRoom | null {
  return readProjectRooms(store).find((room) => room.groupId === groupId) ?? null
}

export function writeProjectRoom(store: ForkStore, room: ForkProjectRoom): void {
  store.write(PROJECT_ROOM_KIND, room.projectId, { groupId: room.groupId }, room.projectId)
}

export function deleteProjectRoom(store: ForkStore, projectId: string): void {
  store.delete(PROJECT_ROOM_KIND, projectId)
}

/** The room (group) and bot of a group member session; set once the bots runtime's groups start. */
type RoomMemberLookup = (sessionId: string) => { groupId: string; botId: string } | null

let roomMemberOf: RoomMemberLookup | null = null

export function noteProjectRoomMembers(lookup: RoomMemberLookup): void {
  roomMemberOf = lookup
}

/** The project a member session's room is linked to, and the member's bot; null for any other. */
export function projectRoomFiling(
  store: ForkStore,
  sessionId: string
): { projectId: string; botId: string } | null {
  const member = roomMemberOf?.(sessionId)
  const room = member && readProjectRooms(store).find((entry) => entry.groupId === member.groupId)
  return member && room ? { projectId: room.projectId, botId: member.botId } : null
}
