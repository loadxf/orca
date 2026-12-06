import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadHosts, peekHosts } from '../../host-catalog/host-store'
import type { HostProfile } from '../../host-catalog/host-profile'
import { readHostStatusReply } from '../../query/host-status-query'
import { readProbedHostCapabilities } from '../../transport/connection/host-status-probe-operations'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { hostBotsKey, readHostBots, type HostBotsRead } from '../../bots/host-bots-read'
import { useFocusedSettingsHostClients } from '../settings-host-client-connections'

export type SettingsComputer = {
  host: HostProfile | null
  /** The phone's paired computers are read and this one isn't among them. */
  unknown: boolean
  client: RpcClient | null
  online: boolean
}

export type ComputerSettings = SettingsComputer & {
  /** What the computer serves phones; null until its status answers. */
  capabilities: readonly string[] | null
  /** Its bots and Bots switch; null until read. */
  bots: HostBotsRead | null
  /** Counts the reads (each reconnect, each change), for pages that read with it. */
  reads: number
  /** Reads the computer again, after a change. */
  refresh: () => void
}

/** A paired computer and its connection, held while its Settings page shows. Pages are keyed on
 *  the computer, so nothing read here outlives a change of `hostId`. */
export function useSettingsComputer(hostId: string): SettingsComputer {
  const [hosts, setHosts] = useState<HostProfile[] | null>(() => peekHosts())
  useEffect(() => {
    void loadHosts().then(setHosts)
  }, [])
  const host = hosts?.find((candidate) => candidate.id === hostId) ?? null
  // Only a paired computer is connected to; an unknown id opens nothing.
  const pairedId = host?.id
  const hostIds = useMemo(() => (pairedId ? [pairedId] : []), [pairedId])
  const { clients } = useFocusedSettingsHostClients(hostIds)
  const entry = clients.find((candidate) => candidate.hostId === hostId)
  return {
    host,
    unknown: hosts !== null && host === null,
    client: entry?.client ?? null,
    online: entry?.state === 'connected'
  }
}

/** One paired computer's settings, read while its Settings page shows and again on reconnect. */
export function useComputerSettings(hostId: string): ComputerSettings {
  const computer = useSettingsComputer(hostId)
  const { client, online } = computer
  const [capabilities, setCapabilities] = useState<readonly string[] | null>(null)
  const [bots, setBots] = useState<HostBotsRead | null>(null)
  const [changes, setChanges] = useState(0)
  const [connections, setConnections] = useState(0)
  // Each time the computer answers again, the pages that read with `reads` read again.
  useEffect(() => {
    if (online) {
      setConnections((count) => count + 1)
    }
  }, [online])
  const reads = changes + connections

  useEffect(() => {
    if (!client || !online) {
      return
    }
    let live = true
    void readHostStatusReply(client)
      .then((reply) => live && setCapabilities(readProbedHostCapabilities(reply)))
      .catch(() => {})
    void readHostBots(client, hostBotsKey(hostId)).then((read) => live && setBots(read))
    return () => {
      live = false
    }
  }, [client, online, hostId, reads])

  const refresh = useCallback(() => setChanges((count) => count + 1), [])
  return { ...computer, capabilities, bots, reads, refresh }
}
