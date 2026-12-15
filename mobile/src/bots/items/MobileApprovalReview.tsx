import { useCallback, useState, useSyncExternalStore } from 'react'
import { View } from 'react-native'
import { isNewerApprovalSubject } from '../../../../src/shared/agent-session/requests/prompts/agent-session-approval-subject'
import { ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMobileStructuredAgentState } from '../../session/native-chat/agent-session/use-mobile-structured-agent-state'
import { useMobileStructuredAgentMutate } from '../../session/native-chat/agent-session/use-mobile-structured-agent-mutation'
import { MobileNativeChatPermission } from '../../session/native-chat/input/prompts/MobileNativeChatPermission'
import { actionableStructuredApproval } from '../../session/native-chat/input/prompts/mobile-structured-actionable-prompt'
import { projectStructuredPermission } from '../../session/native-chat/input/prompts/mobile-structured-agent-prompts'
import { useMobileStructuredPromptResponses } from '../../session/native-chat/input/prompts/use-mobile-structured-prompt-responses'
import { useMobileWorkerApprovals } from '../../session/native-chat/input/prompts/use-mobile-worker-approvals'
import { useMobileNativeChatWorkerApprovalSlot } from '../../session/native-chat/input/prompts/MobileNativeChatWorkerApproval'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'

export function MobileProviderApprovalReview({
  client,
  sessionId,
  itemId,
  onOpen
}: {
  client: RpcClient
  sessionId: string
  itemId: string | null
  onOpen: () => void
}): React.JSX.Element {
  const t = useMobileTranslation()
  const [notice, setNotice] = useState<string | null>(null)
  const subscribe = useCallback((changed: () => void) => client.onStateChange(changed), [client])
  const connected = useSyncExternalStore(subscribe, client.getState) === 'connected'
  const { state, stateRef } = useMobileStructuredAgentState({
    client,
    sessionId,
    sessionKey: sessionId,
    enabled: true,
    connected,
    transcriptStorage: false
  })
  const ready = connected && state.status === 'ready'
  const current = ready ? actionableStructuredApproval(state, itemId ?? undefined) : null
  const mutate = useMobileStructuredAgentMutate({
    client,
    sessionId,
    enabled: ready,
    stateRef,
    onSendError: setNotice
  })
  const { respondPermission } = useMobileStructuredPromptResponses({
    approvalItemId: itemId ?? current?.itemId,
    stateRef,
    mutate,
    questionAnswersSupported: null,
    onSendError: setNotice
  })
  const permission = projectStructuredPermission(current)
  return permission && !isNewerApprovalSubject(permission.subject) ? (
    <View>
      <MobileNativeChatPermission
        key={`${permission.prompt?.itemId}:${permission.prompt?.expectedRevision}`}
        permission={permission}
        onRespond={respondPermission}
        notice={notice}
      />
    </View>
  ) : (
    <ListRow title={t('bots.needs.open', 'Open')} onPress={onOpen} disabled={!connected} />
  )
}

export function MobileWorkerApprovalReview({
  client,
  coordinatorId,
  dispatchId,
  onOpen
}: {
  client: RpcClient
  coordinatorId: string
  dispatchId: string
  onOpen: () => void
}): React.JSX.Element {
  const t = useMobileTranslation()
  const [notice, setNotice] = useState<string | null>(null)
  const subscribe = useCallback((changed: () => void) => client.onStateChange(changed), [client])
  const connState = useSyncExternalStore(subscribe, client.getState)
  const approvals = useMobileWorkerApprovals({
    client,
    connState,
    sessionId: coordinatorId,
    onAnswerError: setNotice
  })
  const { card, strip } = useMobileNativeChatWorkerApprovalSlot(
    {
      ...approvals,
      open: approvals.open.filter(({ approval }) => approval.worker.dispatchId === dispatchId)
    },
    false,
    notice
  )
  return (
    card ?? (
      <ListRow
        title={strip?.title ?? t('bots.needs.open', 'Open')}
        onPress={strip?.expand ?? onOpen}
        disabled={connState !== 'connected'}
      />
    )
  )
}
