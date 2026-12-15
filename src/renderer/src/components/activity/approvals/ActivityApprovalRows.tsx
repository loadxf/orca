import { useMemo, type RefObject } from 'react'
import { useIncomingPairedServerApprovals } from '@/components/bots/use-paired-server-asks'
import { useAppStore } from '@/store'
import {
  resolveStructuredAgentSessionOwner,
  structuredAgentSessionTargetForHost
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { chatPaneKeySessionId } from '../../../../../shared/agent-session/view/chat-pane-address'
import type { AgentPaneThread } from '../threads/activity-thread-types'
import { useAssistantApprovals } from '@/components/fork-assistant/AssistantApprovalService'
import { providerApprovalSessionKey, useProviderApprovals } from './provider-approval-observation'
import { AssistantApprovalRow } from './AssistantApprovalRow'
import { assistantAskProcessing } from '@/components/fork-assistant/assistant-ask-copy'
import { AssistantAskUnconfirmed } from '@/components/fork-assistant/AssistantAskDestination'
import { PairedApprovalRow } from './PairedApprovalRow'
import { ProviderApprovalRow } from './ProviderApprovalRow'
import { useActivityWorkerApprovals, workerApprovalKey } from './activity-worker-approvals'
import { WorkerApprovalRow } from './WorkerApprovalRow'
import { parseOrcaSessionAddress } from '../../../../../shared/agent-session/identity/orca-session-address'
import { structuredAgentSessionStatusFeedKey } from '@/runtime/native-chat/status/structured-agent-session-status-feed'

export function useActivityApprovals() {
  const assistant = useAssistantApprovals()
  const providerAll = useProviderApprovals()
  const paired = useIncomingPairedServerApprovals()
  const workers = useActivityWorkerApprovals()
  const workerDispatches = useMemo(
    () =>
      new Set(
        workers.map(
          ({ target, entry }) =>
            `${structuredAgentSessionStatusFeedKey(target)}\0${entry.approval.worker.dispatchId}`
        )
      ),
    [workers]
  )
  const provider = useMemo(() => {
    const workerItems = new Set(
      workers.flatMap(({ target, entry }) => {
        const session =
          entry.worker.openTarget?.kind === 'chat'
            ? entry.worker.openTarget.sessionId
            : parseOrcaSessionAddress(entry.approval.worker.handle)
        return session
          ? [`${providerApprovalSessionKey(target, session)}\0${entry.approval.approvalId}`]
          : []
      })
    )
    return providerAll.filter(
      (row) =>
        !workerItems.has(
          `${providerApprovalSessionKey(row.target, row.sessionId)}\0${row.itemId ?? ''}`
        )
    )
  }, [providerAll, workers])
  const providerSessions = useMemo(
    () =>
      new Set(
        providerAll.flatMap(({ primaryQuestion, target, sessionId }) =>
          primaryQuestion ? [] : [providerApprovalSessionKey(target, sessionId)]
        )
      ),
    [providerAll]
  )
  return {
    assistant,
    provider,
    paired,
    workers,
    providerSessions,
    workerDispatches,
    count:
      assistant.filter(({ phase }) => phase === 'waiting').length +
      provider.length +
      paired.length +
      workers.length
  }
}

export function isApprovalMirror(
  thread: AgentPaneThread,
  mirrors: Pick<ReturnType<typeof useActivityApprovals>, 'providerSessions' | 'workerDispatches'>
): boolean {
  if (
    (!mirrors.providerSessions.size && !mirrors.workerDispatches.size) ||
    !thread.currentAgentState
  ) {
    return false
  }
  const sessionId = chatPaneKeySessionId(thread.paneKey)
  const dispatch = thread.currentAgentEntry?.orchestration?.dispatchId
  if (!sessionId && !dispatch) {
    return false
  }
  const host = getWorktreeExecutionHostId(
    thread.worktree,
    thread.repo ?? undefined,
    resolveStructuredAgentSessionOwner(useAppStore.getState(), thread.worktree.id) ?? 'local'
  )
  const target = structuredAgentSessionTargetForHost(host)
  return (
    target !== null &&
    ((sessionId !== null &&
      mirrors.providerSessions.has(providerApprovalSessionKey(target, sessionId))) ||
      (dispatch !== undefined &&
        mirrors.workerDispatches.has(
          `${structuredAgentSessionStatusFeedKey(target)}\0${dispatch}`
        )))
  )
}

export function ActivityApprovalRows({
  approvals,
  focusFallback
}: {
  approvals: ReturnType<typeof useActivityApprovals>
  focusFallback: RefObject<HTMLElement | null>
}): React.JSX.Element {
  return (
    <>
      {approvals.assistant.map(({ ask, scope, phase }) =>
        phase === 'blocked' && ask.status === 'running' ? (
          <li key={ask.id} className="px-2 py-2 text-sm">
            {ask.decisionUnavailable ?? assistantAskProcessing('approve')}
          </li>
        ) : phase === 'waiting' || phase === 'blocked' ? (
          <AssistantApprovalRow
            key={ask.id}
            ask={ask}
            scope={scope}
            focusFallback={focusFallback}
          />
        ) : (
          <li key={ask.id} className="px-2 py-2 text-sm">
            {phase === 'unconfirmed' ? (
              <AssistantAskUnconfirmed ask={ask} />
            ) : (
              assistantAskProcessing(phase)
            )}
          </li>
        )
      )}
      {approvals.provider.map((approval) => (
        <ProviderApprovalRow
          key={`provider:${providerApprovalSessionKey(approval.target, approval.sessionId)}:${approval.itemId ?? ''}`}
          approval={approval}
        />
      ))}
      {approvals.paired.map((card) => (
        <PairedApprovalRow key={`paired:${card.messageId}`} card={card} />
      ))}
      {approvals.workers.map((row) => (
        <WorkerApprovalRow key={`worker:${workerApprovalKey(row.target, row.entry)}`} {...row} />
      ))}
    </>
  )
}
