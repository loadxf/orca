import { AsyncLocalStorage } from 'node:async_hooks'
import { awaitsAnswer } from '../bots/bot-request-policy'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { MessageRow } from '../runtime/orchestration/db/orchestration-records'
import { getRemoteOwnedQuestion } from '../runtime/orchestration/db/remote-owned/remote-dispatch-records'
import { ORCHESTRATION_LEGACY_RUN_ID } from '../../shared/orchestration/orchestration-rpc-contract'
import { supersededReplyWarning } from '../runtime/rpc/methods/orchestration/messaging/superseded-reply-warning'
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { isAssistantOutsideChat } from './assistant-chat-kind'
import { readOutsideTurnForm } from './assistant-outside-turn-form'
import { ownerCall } from './assistant-owner-call'

type ApprovedDraft = { id: string; botId: string; mailbox: string }

// The caller of orchestration.reply cannot name this approval-only condition in RPC params.
export const approvedOutsideMail = new AsyncLocalStorage<ApprovedDraft>()

export function outsideMailDraftRefusal(
  db: OrchestrationDb,
  original: MessageRow | undefined,
  draft: ApprovedDraft
): string | null {
  const request = db.getBotRequest(draft.id)
  if (
    !original ||
    original.id !== draft.id ||
    original.to_handle !== draft.mailbox ||
    request?.to_bot_id !== draft.botId ||
    !awaitsAnswer(request.purpose) ||
    original.run_id === ORCHESTRATION_LEGACY_RUN_ID ||
    original.delivery_contract === 'legacy_direct' ||
    original.delivery_contract === 'audit_only' ||
    db.getQuestion(original.id) ||
    getRemoteOwnedQuestion(db, original.id) ||
    db.getPeerMailMessage(original.id) ||
    db.getRun(original.run_id)?.home_database === 'remote'
  ) {
    return 'Orca could not verify the original local request for this draft.'
  }
  const outcome = db.getBotRequestOutcome(original.id)
  if (
    outcome === 'answered' ||
    outcome === 'posted' ||
    db.db
      .prepare('SELECT 1 FROM messages WHERE thread_id = ? AND reply_to = ? LIMIT 1')
      .get(original.thread_id ?? original.id, original.id)
  ) {
    return 'A reply to this request was already sent.'
  }
  if (supersededReplyWarning(db, original)) {
    return 'A newer message has replaced the request this draft answers.'
  }
  return null
}

export async function runApprovedOutsideMail(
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
    !mail ||
    mail.id !== draftTurn.destinationKey ||
    !text ||
    !params ||
    typeof params !== 'object' ||
    !('text' in params) ||
    params.text !== text ||
    !('mailbox' in params) ||
    params.mailbox !== mail.mailbox
  ) {
    return {
      ok: false as const,
      message: 'The original draft turn is no longer available in this chat.'
    }
  }
  const draft = { ...mail, botId: origin.botId }
  const db = runtime.getOrchestrationDb()
  const refusal = outsideMailDraftRefusal(db, db.getMessageById(draft.id), draft)
  if (refusal) {
    return { ok: false as const, message: refusal }
  }
  const result = await approvedOutsideMail.run(draft, () =>
    ownerCall(runtime, sessionId)('orchestration.reply', { id: mail.id, body: text })
  )
  return result.ok
    ? { ok: true as const, line: `Your owner approved ${id}; the reply was sent.` }
    : result
}
