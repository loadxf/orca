import type {
  AgentJournalMessageItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { typedInOrcaByOwner } from '../bots/bot-typed-in-orca'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import { willyDelegation, type WillyGrant } from './willy-delegation'
import { ownerReceiptIncarnation } from './owner-receipt-incarnation'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import { assistantChatTainted } from './assistant-always-allow'
import { isolatesOutsideAssistantContext } from './assistant-outside-owner-launch'

export type AssistantHandover = { workspaceId: string; instanceId: string; folderId: string }
export type AssistantInputSend = {
  fingerprint: string
  handover?: AssistantHandover
  localOwner?: { requestId: string; expiresAt?: number }
  legacyOwner?: true
  mail?: true
  grant?: WillyGrant
}
type SendStore = Pick<AgentSessionRecordStore, 'requireWritableRecord'>
export type AssistantInputStore = SendStore &
  Pick<AgentSessionRecordStore, 'getRecord' | 'readCommandReceipt'>

const sends = new WeakMap<SendStore, BoundedMap<string, AssistantInputSend>>()
const ownerMail = new BoundedMap<string, AssistantInputSend>({ maxEntries: 512 })
function sendKey(sessionId: string, operationId: string): string {
  return `${sessionId}:${operationId}`
}

/** Remember a send whose authority was verified by a receipt or the native handover handler. */
export function noteAssistantSend(
  store: SendStore,
  sessionId: string,
  operationId: string,
  body: AgentJournalMessageItem,
  handover?: AssistantHandover,
  localOwner?: AssistantInputSend['localOwner']
): void {
  let known = sends.get(store)
  if (!known) {
    known = new BoundedMap({ maxEntries: 1024 })
    sends.set(store, known)
  }
  known.set(sendKey(sessionId, operationId), {
    fingerprint: agentSessionSendBodyFingerprint(sessionId, body),
    handover,
    localOwner,
    ...(!localOwner && !handover && body.typedBy?.by !== 'agent' ? { legacyOwner: true } : {})
  })
}

export function noteWillyMailInput(
  sessionId: string,
  operationId: string,
  body: AgentJournalMessageItem,
  proof: NonNullable<AssistantInputSend['localOwner']>
): void {
  ownerMail.set(sendKey(sessionId, operationId), {
    fingerprint: agentSessionSendBodyFingerprint(sessionId, body),
    mail: true,
    localOwner: proof
  })
}

export function noteWillyDelegatedInput(
  sessionId: string,
  operationId: string,
  body: AgentJournalMessageItem,
  grant: WillyGrant,
  live?: () => boolean
): void {
  if (willyDelegation()?.bind(grant, sessionId, operationId, live)) {
    ownerMail.set(sendKey(sessionId, operationId), {
      fingerprint: agentSessionSendBodyFingerprint(sessionId, body),
      mail: true,
      grant
    })
  }
}

function ownerTypedInput(body: AgentJournalMessageItem, operationId: string): boolean {
  return (
    body.role === 'user' &&
    !body.command &&
    typedInOrcaByOwner({ body, itemId: agentJournalSubmissionKey(operationId) }, () => true)
  )
}

/** Send receipts commit with their journal write; the current body must still match that send. */
export async function rememberReceiptedOwnerInput(
  store: AssistantInputStore,
  sessionId: string,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): Promise<void> {
  const operationId = submission.queuedMessageId ?? submission.clientMessageId
  if (
    sends.get(store)?.peek(sendKey(sessionId, operationId)) ||
    !ownerTypedInput(body, operationId)
  ) {
    return
  }
  const read = await store.readCommandReceipt({ kind: 'global' }, operationId).catch(() => null)
  const receipt = read?.verdict === 'readable' ? read.receipt : undefined
  if (
    receipt?.status !== 'accepted' ||
    receipt.sessionId !== sessionId ||
    receipt.method !== 'agentSession.send'
  ) {
    return
  }
  const { result } = receipt
  if (
    (result.kind === 'journal-row' || result.kind === 'queued-draft') &&
    result.ownerInputFingerprint === submission.payloadFingerprint &&
    result.ownerInputFingerprint === agentSessionSendBodyFingerprint(sessionId, body)
  ) {
    if (
      result.localOwnerInput !== undefined &&
      result.localOwnerInput !== ownerReceiptIncarnation
    ) {
      return
    }
    const localOwner =
      result.localOwnerInput === ownerReceiptIncarnation && body.typedBy?.by === 'host'
        ? { requestId: `chat:${sessionId}:${operationId}` }
        : undefined
    noteAssistantSend(store, sessionId, operationId, body, undefined, localOwner)
  }
}

export function recordedSend(
  store: AssistantInputStore,
  sessionId: string,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): AssistantInputSend | undefined {
  const key = sendKey(sessionId, submission.queuedMessageId ?? submission.clientMessageId)
  const send = sends.get(store)?.get(key) ?? ownerMail.get(key)
  if (
    !send ||
    send.fingerprint !== submission.payloadFingerprint ||
    send.fingerprint !== agentSessionSendBodyFingerprint(sessionId, body) ||
    body.command
  ) {
    return undefined
  }
  if (send.mail) {
    const bound = send.grant
      ? willyDelegation()?.current(send.grant) === true
      : (send.localOwner?.expiresAt ?? 0) > Date.now()
    return body.role === 'user' && body.from && bound ? send : undefined
  }
  return (
    send.handover
      ? body.origin === 'took-over' && !body.from && !body.automationRun && !body.memorySource
      : ownerTypedInput(body, submission.clientMessageId)
  )
    ? send
    : undefined
}

export async function verifiedWillyInputHasPrivateContext(
  store: AssistantInputStore,
  sessionId: string,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): Promise<boolean> {
  await rememberReceiptedOwnerInput(store, sessionId, submission, body)
  const send = recordedSend(store, sessionId, submission, body)
  return !!send?.localOwner || !!send?.grant
}

export function consumeAssistantMailInput(sessionId: string, operationId: string): void {
  ownerMail.delete(sendKey(sessionId, operationId))
}

/** A definite pre-admission refusal can retry the same mail. Unknown outcomes keep their binding. */
export function releaseRefusedWillyMailInput(sessionId: string, operationId: string): void {
  const key = sendKey(sessionId, operationId)
  const input = ownerMail.get(key)
  if (!input) {
    return
  }
  ownerMail.delete(key)
  if (input.grant) {
    willyDelegation()?.releaseRefusedHandoff(input.grant, sessionId, operationId)
  }
}

export async function selectOutsideAssistantInput(
  store: AssistantInputStore,
  record: AgentSessionRecord,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): Promise<boolean> {
  if (!isolatesOutsideAssistantContext(record) || body.typedBy?.by !== 'host') {
    return false
  }
  await rememberReceiptedOwnerInput(store, record.sessionId, submission, body)
  const send = recordedSend(store, record.sessionId, submission, body)
  return (
    !!send &&
    !send.handover &&
    !send.mail &&
    (!!send.localOwner || !assistantChatTainted(record.sessionId))
  )
}
