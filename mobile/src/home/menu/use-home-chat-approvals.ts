import { useMemo, useSyncExternalStore } from 'react'
import { chatPaneKeySessionId } from '../../../../src/shared/agent-session/view/chat-pane-address'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import type { AgentListRow } from '../../agents/agent-list-rows'
import { mobileStructuredSessionStatusFeed } from '../../session/native-chat/agent-session/mobile-structured-session-status-feed'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { scopeRpcClientToExecutionHost } from '../../worktree/execution-hosts/execution-host-scoped-rpc-client'

export type HomeChatApproval = {
  client: RpcClient
  sessionId: string
  promptIds: readonly (string | null)[]
}
const EMPTY: ReadonlyMap<string, HomeChatApproval> = new Map()

/** The phone's existing status stream supplies identities only; review reads the owning session. */
export function useHomeChatApprovals(
  rows: readonly AgentListRow[],
  clients: readonly { hostId: string; client: RpcClient }[]
): ReadonlyMap<string, HomeChatApproval> {
  const observation = useMemo(() => {
    const byHost = new Map(clients.map(({ hostId, client }) => [hostId, client]))
    const candidates = rows.flatMap((row) => {
      const paired = byHost.get(row.hostId)
      const sessionId = chatPaneKeySessionId(row.entry.agent.paneKey)
      if (!paired || !sessionId || row.stale || row.offline) {
        return []
      }
      const host = row.entry.executionHost ?? LOCAL_EXECUTION_HOST_ID
      const client =
        host === LOCAL_EXECUTION_HOST_ID ? paired : scopeRpcClientToExecutionHost(paired, host)
      return [{ key: row.key, client, sessionId, feed: mobileStructuredSessionStatusFeed(client) }]
    })
    let snapshot = EMPTY
    const read = (): ReadonlyMap<string, HomeChatApproval> => {
      const next = new Map<string, HomeChatApproval>()
      for (const { key, client, sessionId, feed } of candidates) {
        const status = feed.getSnapshot().get(sessionId)
        if (
          client.getState() !== 'connected' ||
          status?.status !== 'attention' ||
          status.hostExecutionOwned !== true
        ) {
          continue
        }
        const promptIds = status.pendingApprovalIds ?? (status.awaitsApproval ? [null] : [])
        if (promptIds.length > 0) {
          next.set(key, { client, sessionId, promptIds })
        }
      }
      if (
        next.size === snapshot.size &&
        [...next].every(([key, entry]) => {
          const previous = snapshot.get(key)?.promptIds
          return (
            previous?.length === entry.promptIds.length &&
            previous.every((id, index) => entry.promptIds[index] === id)
          )
        })
      ) {
        return snapshot
      }
      snapshot = next
      return next
    }
    return {
      read,
      subscribe: (changed: () => void) => {
        const feeds = new Set(candidates.map(({ feed }) => feed))
        const stops = [...feeds].map((feed) => feed.subscribe(changed))
        return () => stops.forEach((stop) => stop())
      }
    }
  }, [clients, rows])
  return useSyncExternalStore(observation.subscribe, observation.read, observation.read)
}
