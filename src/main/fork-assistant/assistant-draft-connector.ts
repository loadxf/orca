import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash, randomUUID } from 'node:crypto'
import type { AgentJournalConnectorDelivery } from '../../shared/agent-session/journal/agent-journal-bot-message-fields'
import { ConnectorActionResponse } from '../../shared/connector-action-contract'
import type { ConnectorCloud } from '../connector-cloud/connector-cloud'
import { SIGNED_OUT } from '../connector-cloud/connector-cloud-request'
import type { ConnectorTransport } from '../connector-cloud/connector-machine'
import { chatPaneKey } from '../external-conversations/external-conversation-chat'
import { connectorPostAttempts } from '../external-conversations/connector-post-attempts'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { classifyOutsideReplyFailure, ownerCall, type AskCall } from './assistant-owner-call'

// Local connector post attempts are only observable during this host process.
export const connectorDraftProcess = randomUUID()
export const OUTSIDE_CONNECTOR_REPLY_SENT =
  'A reply to the original connector request was already posted.'

type Delivery = Omit<AgentJournalConnectorDelivery, 'carried'>
export type OutsideConnectorTarget = Delivery & { openedAt: number }
export type OutsideConnectorAction = Pick<Delivery, 'conversation' | 'deliveryId'> & {
  kind: 'connector'
  text: string
  processId: string
}
type ApprovedConnectorDraft = OutsideConnectorTarget & { sessionId: string; botId: string }
export const approvedOutsideConnector = new AsyncLocalStorage<
  ApprovedConnectorDraft & { isLatest: () => Promise<boolean> }
>()

export function connectorDraftTransport(
  cloud: ConnectorCloud,
  account: string
): ConnectorTransport {
  return {
    call: async (path, body, schema, options) =>
      cloud.signedInAccount() === account ? cloud.call(path, body, schema, options) : SIGNED_OUT
  }
}

export function connectorDraftKey(target: Delivery): string {
  const { account, deliveryId, conversation } = target
  return createHash('sha256')
    .update(JSON.stringify([account, conversation.source, conversation.externalId, deliveryId]))
    .digest('hex')
}

export function outsideConnectorDraftRefusal(
  runtime: OrcaRuntimeService,
  draft: ApprovedConnectorDraft
): string | null {
  const paneKey = chatPaneKey(draft.sessionId)
  const target = runtime.getExternalConversationSeam()?.replyTarget(paneKey)
  const { source, externalId } = draft.conversation
  if (
    !target ||
    target.bot?.botId !== draft.botId ||
    target.key.source !== source ||
    target.key.externalId !== externalId ||
    runtime.getConnectorCloud()?.signedInAccount() !== draft.account
  ) {
    return 'Orca could not verify the original connector thread. Check that thread before replying manually.'
  }
  if (
    connectorPostAttempts.confirmedReply(
      paneKey,
      draft.account,
      externalId,
      draft.deliveryId,
      draft.openedAt
    )
  ) {
    return OUTSIDE_CONNECTOR_REPLY_SENT
  }
  if (target.turnId !== null && target.answerDeliveryId !== draft.deliveryId) {
    return 'The original connector request has changed. Check the thread before replying.'
  }
  return connectorPostAttempts.since(paneKey, draft.openedAt, undefined, externalId)
    ? 'A reply may have been posted already. Check the original connector thread before replying.'
    : null
}

export async function runApprovedOutsideConnector(
  runtime: OrcaRuntimeService,
  draft: ApprovedConnectorDraft,
  text: string,
  isLatest: () => Promise<boolean>,
  call: AskCall = ownerCall(runtime)
) {
  const refusal = outsideConnectorDraftRefusal(runtime, draft)
  if (refusal) {
    return { ok: false as const, message: refusal, preEffect: 'refused' as const }
  }
  const response = await approvedOutsideConnector.run({ ...draft, isLatest }, () =>
    call('connector.act', {
      sessionId: draft.sessionId,
      verb: 'reply',
      args: { text, postId: `assistant-draft-${connectorDraftKey(draft)}` }
    })
  )
  if (!response.ok) {
    return classifyOutsideReplyFailure(response)
  }
  const { data } = ConnectorActionResponse.safeParse(response.result)
  if (!data?.ok) {
    if (data?.refusal && data.refusal !== 'post_uncertain') {
      return {
        ok: false as const,
        message: data.message ?? 'The connector did not accept the reply.',
        preEffect: data.refusal === 'not_connected' ? ('retry' as const) : ('refused' as const)
      }
    }
    return {
      ok: false as const,
      uncertain: true as const,
      message:
        data?.message ??
        'Orca could not confirm the reply. Check the connector thread before trying again.'
    }
  }
  return {
    ok: true as const,
    line:
      data.result.queued === true
        ? 'Orca queued the approved reply.'
        : 'Orca sent the approved reply.'
  }
}
