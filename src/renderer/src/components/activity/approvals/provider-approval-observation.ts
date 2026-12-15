import { useEffect, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store'
import {
  getStructuredAgentSessionStatusFeed,
  structuredAgentSessionStatusFeedKey
} from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AgentSessionStatusSummary } from '../../../../../shared/agent-session/agent-session-wire'

export type ProviderApproval = {
  target: RuntimeClientTarget
  sessionId: string
  itemId: string | null
  agent: AgentSessionStatusSummary['agent']
  primaryQuestion: boolean
  name?: string
  at: number
}

export function providerApprovalSessionKey(target: RuntimeClientTarget, sessionId: string): string {
  return `${structuredAgentSessionStatusFeedKey(target)}\0${sessionId}`
}

const EMPTY: readonly ProviderApproval[] = []
let snapshot = EMPTY
const listeners = new Set<() => void>()

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const read = (): readonly ProviderApproval[] => snapshot

export function useProviderApprovals(): readonly ProviderApproval[] {
  return useSyncExternalStore(subscribe, read, read)
}

/** Reuse the status feeds even when no transcript is loaded. Details come from the journal on review. */
export function useWatchProviderApprovals(): void {
  const environments = useAppStore((state) => state.runtimeEnvironments)
  useEffect(() => watchProviderApprovalFeeds(environments), [environments])
}

function watchProviderApprovalFeeds(
  environments: ReturnType<typeof useAppStore.getState>['runtimeEnvironments']
): () => void {
  const hosts = [
    LOCAL_EXECUTION_HOST_ID,
    ...environments.map((row) => toRuntimeExecutionHostId(row.id))
  ]
  const bySession = new Map<string, readonly ProviderApproval[]>()
  const publish = (): void => {
    snapshot = bySession.size === 0 ? EMPTY : Array.from(bySession.values()).flat()
    listeners.forEach((listener) => listener())
  }
  const stops = hosts.flatMap((host) => {
    const target = structuredAgentSessionTargetForHost(host)
    if (!target) {
      return []
    }
    const feed = getStructuredAgentSessionStatusFeed(target)
    const activeSessions = new Set<string>()
    const project = (ids: ReadonlySet<string> | null): void => {
      const statuses = feed.getSnapshot()
      const changed = ids ?? new Set([...statuses.keys(), ...activeSessions])
      let dirty = false
      for (const id of changed) {
        const summary = statuses.get(id)
        const key = providerApprovalSessionKey(target, id)
        if (summary?.status !== 'attention' || feed.getSessionObservation(id) !== 'live') {
          activeSessions.delete(id)
          dirty = bySession.delete(key) || dirty
          continue
        }
        const itemIds = summary.pendingApprovalIds ?? (summary.awaitsApproval ? [null] : [])
        const previous = bySession.get(key)
        if (itemIds.length === 0) {
          activeSessions.delete(id)
          dirty = bySession.delete(key) || dirty
          continue
        }
        const at = summary.statusStartedAt ?? previous?.[0]?.at ?? summary.updatedAt
        const primaryQuestion = summary.awaitsBlockingQuestion !== undefined
        if (
          previous?.length === itemIds.length &&
          previous.every(
            (row, index) =>
              row.itemId === itemIds[index] &&
              row.primaryQuestion === primaryQuestion &&
              row.name === summary.conversationName &&
              row.at === at
          )
        ) {
          continue
        }
        bySession.set(
          key,
          itemIds.map((itemId) => ({
            target,
            sessionId: id,
            itemId,
            agent: summary.agent,
            primaryQuestion,
            name: summary.conversationName,
            at
          }))
        )
        activeSessions.add(id)
        dirty = true
      }
      if (dirty) {
        publish()
      }
    }
    const unsubscribe = feed.subscribe(project)
    const release = feed.activate()
    project(null)
    return [
      () => {
        unsubscribe()
        release()
      }
    ]
  })
  return () => {
    stops.forEach((stop) => stop())
    bySession.clear()
    publish()
  }
}
