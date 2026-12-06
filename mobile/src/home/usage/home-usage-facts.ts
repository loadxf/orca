import { useSyncExternalStore } from 'react'
import type { HostProfile } from '../../host-catalog/host-profile'
import type { HomeStatsSummary } from '../../stats/home-stats-total'
import type { ConnectionState } from '../../transport/connection/connection-state'

/** What Usage shows besides each computer's usage stream: Home owns the connections, so it publishes these. */
export type HomeUsageFacts = Readonly<{
  hosts: readonly HostProfile[]
  connectedHosts: readonly HostProfile[]
  hostStates: Readonly<Record<string, ConnectionState>>
  /** When each computer last connected: a usage snapshot older than that is from a past connection. */
  hostLastConnected: Readonly<Record<string, number | null>>
  stats: HomeStatsSummary | null
}>

const EMPTY: HomeUsageFacts = {
  hosts: [],
  connectedHosts: [],
  hostStates: {},
  hostLastConnected: {},
  stats: null
}

let current = EMPTY
const listeners = new Set<() => void>()

export function publishHomeUsageFacts(next: HomeUsageFacts): void {
  if (
    next.hosts === current.hosts &&
    next.connectedHosts === current.connectedHosts &&
    next.hostStates === current.hostStates &&
    next.hostLastConnected === current.hostLastConnected &&
    next.stats === current.stats
  ) {
    return
  }
  current = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const read = (): HomeUsageFacts => current

export function useHomeUsageFacts(): HomeUsageFacts {
  return useSyncExternalStore(subscribe, read, read)
}
