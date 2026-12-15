import { useEffect, useState, useSyncExternalStore } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { createAgentStatusEpochSelector } from '@/lib/agent-status/evidence/agent-status-epoch-selector'
import type { AppState } from '@/store/types'
import {
  orchestrationProducer,
  selectVisibleAgentOrchestration
} from '@/runtime/agent-orchestration/visible-agent-orchestration'
import {
  resolveStructuredAgentSessionOwner,
  structuredAgentSessionTargetForHost
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { structuredAgentSessionStatusFeedKey } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import {
  useNativeChatPinnedWorkerApprovals,
  type NativeChatWorkerApproval
} from '@/components/native-chat/worker-approvals/native-chat-worker-approval-feed'
import { parseOrcaSessionAddress } from '../../../../../shared/agent-session/identity/orca-session-address'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type ActivityWorkerApproval = {
  target: RuntimeClientTarget
  entry: NativeChatWorkerApproval
}
const EMPTY: readonly ActivityWorkerApproval[] = []
let snapshot = EMPTY
const byParty = new Map<string, readonly ActivityWorkerApproval[]>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const read = (): readonly ActivityWorkerApproval[] => snapshot

export function workerApprovalKey(
  target: RuntimeClientTarget,
  entry: NativeChatWorkerApproval
): string {
  return `${structuredAgentSessionStatusFeedKey(target)}\0${entry.approval.worker.dispatchId}\0${entry.approval.approvalId}`
}

function publish(): void {
  const unique = new Map<string, ActivityWorkerApproval>()
  for (const rows of byParty.values()) {
    for (const row of rows) {
      unique.set(workerApprovalKey(row.target, row.entry), row)
    }
  }
  snapshot = unique.size ? [...unique.values()] : EMPTY
  listeners.forEach((listener) => listener())
}

export function useActivityWorkerApprovals(): readonly ActivityWorkerApproval[] {
  return useSyncExternalStore(subscribe, read, read)
}

/** Only known worker coordinators get a subscription, on the runtime already serving their workspace. */
export function ActivityWorkerApprovalsWatch(): React.JSX.Element {
  const [selectParties] = useState(() =>
    createAgentStatusEpochSelector(
      (state: AppState, runtime: ReturnType<typeof selectVisibleAgentOrchestration>) => {
        const found = new Set<string>()
        for (const [paneKey, status] of state.agentStatusByPaneKey.entries()) {
          const stored = runtime[paneKey]
          const worker = stored ?? status.orchestration
          const party = worker?.coordinatorHandle
          if (
            !party ||
            !parseOrcaSessionAddress(party) ||
            (worker.dispatchStatus !== 'dispatched' &&
              !worker.attention?.categories.includes('approval'))
          ) {
            continue
          }
          const workspaceId =
            status.worktreeId ?? state.agentStatusByPaneKey.projection.rowWorktree(paneKey)
          const host = stored
            ? orchestrationProducer(stored)
            : workspaceId
              ? resolveStructuredAgentSessionOwner(state, workspaceId)
              : null
          if (host) {
            found.add(`${host}\0${party}`)
          }
        }
        return [...found]
      }
    )
  )
  const parties = useAppStore(
    useShallow((state) => selectParties(state, selectVisibleAgentOrchestration(state)))
  )
  return (
    <>
      {parties.map((key) => (
        <WorkerPartyWatch key={key} identity={key} />
      ))}
    </>
  )
}

function WorkerPartyWatch({ identity }: { identity: string }): null {
  const [host, party] = identity.split('\0')
  const target = structuredAgentSessionTargetForHost(host)
  const entries = useNativeChatPinnedWorkerApprovals(
    target ?? { kind: 'local' },
    target ? party : null
  )
  useEffect(() => {
    const currentTarget = structuredAgentSessionTargetForHost(host)
    if (!currentTarget) {
      return
    }
    const open = entries.filter(({ approval }) => approval.state === 'open')
    if (!open.length && !byParty.has(identity)) {
      return
    }
    byParty.set(
      identity,
      open.map((entry) => ({ target: currentTarget, entry }))
    )
    publish()
    return () => {
      if (byParty.delete(identity)) {
        publish()
      }
    }
  }, [entries, host, identity])
  return null
}
