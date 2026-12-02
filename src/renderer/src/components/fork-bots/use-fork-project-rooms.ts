// Each project's room (plan 7), kept current with the host's changes (fork-owned).
import { useSyncExternalStore } from 'react'
import type { ForkProjectRoom } from '../../../../shared/fork-bots/fork-project-room-types'

let rooms: readonly ForkProjectRoom[] = []
let started = false
const listeners = new Set<() => void>()

async function refresh(): Promise<void> {
  rooms = (await window.api.forkBots?.listProjectRooms()) ?? []
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!started) {
    started = true
    window.api.forkBots?.onChanged(() => void refresh())
    void refresh()
  }
  return () => listeners.delete(listener)
}

const read = (): readonly ForkProjectRoom[] => rooms

export function useForkProjectRooms(): readonly ForkProjectRoom[] {
  return useSyncExternalStore(subscribe, read, read)
}

/** Whether this group is a project's room, whose members and answering bot follow the project. */
export function useIsForkProjectRoom(groupId: string | undefined): boolean {
  const all = useForkProjectRooms()
  return groupId !== undefined && all.some((room) => room.groupId === groupId)
}
