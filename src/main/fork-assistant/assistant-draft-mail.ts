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
import { classifyOutsideReplyFailure, ownerCall } from './assistant-owner-call'
import {
  connectorDraftKey,
  connectorDraftProcess,
  outsideConnectorDraftRefusal,
  type OutsideConnectorTarget,
  runApprovedOutsideConnector
} from './assistant-draft-connector'

export const OUTSIDE_DRAFT_RECOVERY =
  'Orca could not verify where to send this draft. Check the original request or thread, then send the reply manually if it still needs an answer.'
export const OUTSIDE_REPLY_ALREADY_SENT = 'A reply to this request was already sent.'
export const OUTSIDE_DRAFT_HOST_UNAVAILABLE = {
  ok: false,
  message:
    'Orca could not open the original chat yet. Nothing was sent. Review it again when the host is available.',
  preEffect: 'retry'
} as const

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

type ReplyRefusal = { ok: false; message: string; preEffect: 'retry' | 'refused'; needsHost?: true }
type CheckedReply = { ok: true; text: string } & (
  | { kind: 'mail'; draft: ApprovedDraft }
  | {
      kind: 'connector'
      draft: OutsideConnectorTarget & { sessionId: string; botId: string }
      isLatest: () => Promise<boolean>
    }
)

const refuseReply = (
  message: string,
  preEffect: ReplyRefusal['preEffect'] = 'refused'
): ReplyRefusal => ({ ok: false, message, preEffect })

/** Owner-visible eligibility and execution use the same journal and route checks. */
export async function checkOutsideReply(
  runtime: OrcaRuntimeService,
  { params, origin, draftTurn }: AssistantAsk,
  mode: 'review' | 'send'
): Promise<CheckedReply | ReplyRefusal> {
  const sessionId = origin?.sessionId
  if (
    !origin ||
    !sessionId ||
    !draftTurn ||
    !params ||
    typeof params !== 'object' ||
    !('kind' in params)
  ) {
    return refuseReply(OUTSIDE_DRAFT_RECOVERY)
  }
  try {
    // A resolved mail reply stays hidden even after its original journal has gone away.
    const mailRoute =
      params.kind === 'mail' ? outsideMailReviewRoute(runtime, { params, origin, draftTurn }) : null
    if (mailRoute?.refusal) {
      return refuseReply(mailRoute.refusal)
    }
    if (!getStructuredAgentSessionHost()) {
      if (mode === 'review') {
        return { ...OUTSIDE_DRAFT_HOST_UNAVAILABLE, needsHost: true }
      }
      await runtime.ensureStructuredAgentSessionHost()
    }
    const host = getStructuredAgentSessionHost()
    if (!host) {
      return OUTSIDE_DRAFT_HOST_UNAVAILABLE
    }
    const isHome = (id: string) => runtime.bots.list().some((bot) => bot.chatSessionId === id)
    if (
      host.deps.store.getConversation(sessionId)?.location.executionHostId !== 'local' ||
      !isAssistantOutsideChat(sessionId, undefined, isHome) ||
      forkBotOfSession(sessionId)?.botId !== origin.botId
    ) {
      return refuseReply(OUTSIDE_DRAFT_RECOVERY)
    }
    const reads = await host.journalReads(sessionId)
    if (!reads) {
      return OUTSIDE_DRAFT_HOST_UNAVAILABLE
    }
    const proposal = await readOutsideTurnForm(reads, draftTurn.turnId, draftTurn)
    const text = proposal?.form.reply
    if (!proposal || !text || !('text' in params) || params.text !== text) {
      return refuseReply('The exact original draft is no longer available. Nothing was sent.')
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
        return refuseReply(OUTSIDE_DRAFT_RECOVERY)
      }
      const draft = { ...connector, sessionId, botId: origin.botId }
      const refusal = outsideConnectorDraftRefusal(runtime, draft)
      if (refusal) {
        return refuseReply(refusal)
      }
      const isLatest = async () =>
        (await reads.promptItem('last'))?.itemId === proposal.openerItemId
      return (await isLatest())
        ? { ok: true, kind: 'connector', text, draft, isLatest }
        : refuseReply(
            'The original request is no longer the latest in this chat. Check the thread before replying.'
          )
    }
    if (
      !mailRoute ||
      !proposal.mail ||
      proposal.mail.id !== mailRoute.draft.id ||
      proposal.mail.mailbox !== mailRoute.draft.mailbox
    ) {
      return refuseReply(OUTSIDE_DRAFT_RECOVERY)
    }
    return { ok: true, kind: 'mail', text, draft: mailRoute.draft }
  } catch {
    return refuseReply(
      'Orca could not verify the original draft yet. Nothing was sent. Review it again when the host is available.',
      'retry'
    )
  }
}

function outsideMailReviewRoute(
  runtime: OrcaRuntimeService,
  { params, origin, draftTurn }: Pick<AssistantAsk, 'params' | 'origin' | 'draftTurn'>
): { draft: ApprovedDraft; refusal: string | null } | null {
  if (
    !draftTurn ||
    !origin ||
    !params ||
    typeof params !== 'object' ||
    !('kind' in params) ||
    params.kind !== 'mail' ||
    !('id' in params) ||
    params.id !== draftTurn.destinationKey ||
    !('mailbox' in params) ||
    typeof params.mailbox !== 'string'
  ) {
    return null
  }
  const peerConversationId = 'peerConversationId' in params ? params.peerConversationId : undefined
  if (peerConversationId !== undefined && typeof peerConversationId !== 'string') {
    return null
  }
  const { destinationKey: id } = draftTurn
  const draft = {
    id,
    mailbox: params.mailbox,
    peerConversationId,
    botId: origin.botId,
    sessionId: origin.sessionId ?? undefined
  }
  const db = runtime.getOrchestrationDb()
  return { draft, refusal: outsideMailDraftRefusal(db, db.getMessageById(id), draft) }
}

export async function runApprovedOutsideReply(runtime: OrcaRuntimeService, ask: AssistantAsk) {
  const checked = await checkOutsideReply(runtime, ask, 'send')
  if (!checked.ok) {
    return checked
  }
  if (checked.kind === 'connector') {
    return runApprovedOutsideConnector(runtime, checked.draft, checked.text, checked.isLatest)
  }
  const { draft, text } = checked
  const result = await approvedOutsideMail.run(draft, () =>
    ownerCall(runtime, draft.sessionId)('orchestration.reply', { id: draft.id, body: text })
  )
  return result.ok
    ? {
        ok: true as const,
        line: draft.peerConversationId
          ? `Your owner approved ${ask.id}; Orca queued the reply for the paired Orca.`
          : `Your owner approved ${ask.id}; the reply was sent.`
      }
    : classifyOutsideReplyFailure(result)
}
