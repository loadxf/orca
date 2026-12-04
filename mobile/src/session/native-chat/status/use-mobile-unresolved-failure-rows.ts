import { useMemo } from 'react'
import { agentSessionUnresolvedFailureRows } from '../../../../../src/shared/agent-session/failures/agent-session-visible-failures'
import type { AgentJournalRenderItem } from '../../../../../src/shared/agent-session/journal/agent-session-journal-types'
import { latestRootTurnStoppedOrFailed } from '../../../../../src/shared/fork-bots/chat-condition-status'

/** What makes the open chat need resolving: unresolved setup failures, and a latest turn that
 *  failed, was stopped, or lost its agent. */
export function useMobileChatIssues(items: readonly AgentJournalRenderItem[]): {
  unresolvedFailureRows: ReadonlySet<string>
  latestTurnStopped: boolean
} {
  const unresolvedFailureRows = useMobileUnresolvedFailureRows(items)
  const latestTurnStopped = useMemo(() => latestRootTurnStoppedOrFailed(items), [items])
  return { unresolvedFailureRows, latestTurnStopped }
}

/** Setup failure rows no later successful turn resolved, as desktop reads them. */
export function useMobileUnresolvedFailureRows(
  items: readonly AgentJournalRenderItem[]
): ReadonlySet<string> {
  // Keyed by its ids so a streamed reply or a send leaves the set, and every notice row, alone.
  const key = useMemo(
    () => agentSessionUnresolvedFailureRows(items, { sentMessages: false }).join('\n'),
    [items]
  )
  // No rows is an empty key, and ''.split gives [''], which counted every chat as failed.
  return useMemo(() => new Set(key ? key.split('\n') : []), [key])
}
