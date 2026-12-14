// The name of the project a group is the room of, or null for any other group (fork-owned).
import { useAppStore } from '@/store'
import { useForkProjectRooms } from './use-fork-project-rooms'

export function useForkProjectRoomName(groupId: string | undefined): string | null {
  const projectId = useForkProjectRooms().find((room) => room.groupId === groupId)?.projectId
  return useAppStore((s) =>
    projectId === undefined
      ? null
      : (s.projects.find((project) => project.id === projectId)?.displayName ?? '')
  )
}
