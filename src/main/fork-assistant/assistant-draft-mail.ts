import { AsyncLocalStorage } from 'node:async_hooks'
import { awaitsAnswer } from '../bots/bot-request-policy'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { MessageRow } from '../runtime/orchestration/db/orchestration-records'
import { getRemoteOwnedQuestion } from '../runtime/orchestration/db/remote-owned/remote-dispatch-records'
import { ORCHESTRATION_LEGACY_RUN_ID } from '../../shared/orchestration/orchestration-rpc-contract'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import { supersededReplyWarning } from '../runtime/rpc/methods/orchestration/messaging/superseded-reply-warning'
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { isAssistantOutsideChat } from './assistant-chat-kind'
import { readOutsideTurnForm } from './assistant-outside-turn-form'
import { ownerCall } from './assistant-owner-call'
import {
  connectorDraftKey,
  connectorDraftProcess,
  runApprovedOutsideConnector
} from './assistant-draft-connector'

export const OUTSIDE_DRAFT_RECOVERY =
  'Orca could not verify where to send this draft. Check the original request or thread, then send the reply manually if it still needs an answer.'
export const OUTSIDE_REPLY_ALREADY_SENT = 'A reply to this request was already sent.'

export type OutsideMailTarget = { id: string; mailbox: string; peerConversationId?: string }
export type OutsideMailAction = OutsideMailTarget & { kind: 'mail'; text: string }
type ApprovedDraft = OutsideMailTarget & { botId: string; sessionId?: string }

export function outsideMailTarget(
  db: OrchestrationDb,
  mail: { id: string; mailbox: string }
): OutsideMailTarget {
  const peer = db.getPeerMailMessage(mail.id)
  return peer ? { ...mail, peerConversationId: peer.conversation_id } : mail
}

// The caller of orchestration.reply cannot name this approval-only condition in RPC params.
export const approvedOutsideMail = new AsyncLocalStorage<ApprovedDraft>()

export function outsideMailDraftRefusal(
  db: OrchestrationDb,
  original: MessageRow | undefined,
  draft: ApprovedDraft
): string | null {
  const request = db.getBotRequest(draft.id)
  const peer = db.getPeerMailMessage(draft.id)
  if (
    !original ||
    original.id !== draft.id ||
    original.to_handle !== draft.mailbox ||
    (request && (request.to_bot_id !== draft.botId || !awaitsAnswer(request.purpose))) ||
    original.run_id === ORCHESTRATION_LEGACY_RUN_ID ||
    original.delivery_contract === 'legacy_direct' ||
    original.delivery_contract === 'audit_only' ||
    db.getQuestion(original.id) ||
    getRemoteOwnedQuestion(db, original.id) ||
    db.getRun(original.run_id)?.home_database === 'remote' ||
    (peer
      ? peer.conversation_id !== draft.peerConversationId ||
        db.getPeerMailConversation(peer.conversation_id)?.role !== 'peer'
      : draft.peerConversationId !== undefined ||
        (!request &&
          (!draft.sessionId ||
            !isOrcaSessionId(draft.sessionId) ||
            draft.mailbox !== formatOrcaSessionAddress(draft.sessionId))))
  ) {
    return 'Orca could not verify the original local request for this draft.'
  }
  const outcome = db.getBotRequestOutcome(original.id)
  if (
    outcome === 'answered' ||
    outcome === 'posted' ||
    db.db
      .prepare('SELECT 1 FROM messages WHERE thread_id = ? AND reply_to = ? LIMIT 1')
      .get(original.thread_id ?? original.id, original.id) ||
    (peer &&
      db.db
        .prepare(
          `SELECT 1 FROM federation_relay_items
           WHERE dispatch_id = ? AND direction = 'to_home' AND kind = 'peer_mail'
           AND json_extract(payload, '$.replyTo') = ? LIMIT 1`
        )
        .get(peer.conversation_id, original.id))
  ) {
    return OUTSIDE_REPLY_ALREADY_SENT
  }
  if (supersededReplyWarning(db, original)) {
    return 'A newer message has replaced the request this draft answers.'
  }
  return null
}

export async function runApprovedOutsideReply(
  runtime: OrcaRuntimeService,
  { id, params, origin, draftTurn }: AssistantAsk
) {
  const sessionId = origin?.sessionId
  const isHome = (sessionId: string) =>
    runtime.bots.list().some((bot) => bot.chatSessionId === sessionId)
  if (
    !origin ||
    !sessionId ||
    !draftTurn ||
    !isAssistantOutsideChat(sessionId, undefined, isHome) ||
    forkBotOfSession(sessionId)?.botId !== origin.botId
  ) {
    return { ok: false as const, message: 'Orca could not verify this draft’s original chat.' }
  }
  const reads = await getStructuredAgentSessionHost()?.journalReads(sessionId)
  const proposal = reads && (await readOutsideTurnForm(reads, draftTurn.turnId, draftTurn))
  const mail = proposal?.mail
  const text = proposal?.form.reply
  if (
    !proposal ||
    !text ||
    !params ||
    typeof params !== 'object' ||
    !('text' in params) ||
    params.text !== text ||
    !('kind' in params)
  ) {
    return {
      ok: false as const,
      message: 'The original draft turn is no longer available in this chat.'
    }
  }
  if (params.kind === 'connector') {
    const connector = proposal.connector
    if (
      !connector ||
      !('processId' in params) ||
      params.processId !== connectorDraftProcess ||
      !('deliveryId' in params) ||
      params.deliveryId !== connector.deliveryId ||
      connectorDraftKey(connector) !== draftTurn.destinationKey
    ) {
      return { ok: false as const, message: OUTSIDE_DRAFT_RECOVERY }
    }
    return runApprovedOutsideConnector(
      runtime,
      { ...connector, sessionId, botId: origin.botId },
      text,
      async () => (await reads?.promptItem('last'))?.itemId === proposal.openerItemId
    )
  }
  if (
    params.kind !== 'mail' ||
    !mail ||
    mail.id !== draftTurn.destinationKey ||
    !('id' in params) ||
    params.id !== mail.id ||
    !('mailbox' in params) ||
    params.mailbox !== mail.mailbox
  ) {
    return { ok: false as const, message: OUTSIDE_DRAFT_RECOVERY }
  }
  const db = runtime.getOrchestrationDb()
  const peerConversationId = 'peerConversationId' in params ? params.peerConversationId : undefined
  if (peerConversationId !== undefined && typeof peerConversationId !== 'string') {
    return { ok: false as const, message: 'Orca could not verify the original mail route.' }
  }
  const draft = { ...mail, botId: origin.botId, sessionId, peerConversationId }
  const refusal = outsideMailDraftRefusal(db, db.getMessageById(draft.id), draft)
  if (refusal) {
    return { ok: false as const, message: refusal }
  }
  const result = await approvedOutsideMail.run(draft, () =>
    ownerCall(runtime, sessionId)('orchestration.reply', { id: mail.id, body: text })
  )
  return result.ok
    ? {
        ok: true as const,
        line: peerConversationId
          ? `Your owner approved ${id}; Orca queued the reply for the paired Orca.`
          : `Your owner approved ${id}; the reply was sent.`
      }
    : result
}
