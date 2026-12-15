import type {
  AgentJournalMessageItem,
  AgentJournalRenderItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { typedInOrcaByOwner } from '../bots/bot-typed-in-orca'
import { forkCallerTokens, type ForkCallerGrant } from '../fork-bots/fork-caller-tokens'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import type { StructuredAgentSessionProviderChild } from '../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import type { StructuredAgentSessionDeliveryLoopDeps } from '../native-chat/agent-session-wire/delivery/structured-agent-session-delivery-loop-deps'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import { assistantChatTainted } from './assistant-always-allow'
import { recordedAssistantChatKind } from './assistant-chat-kind'
import { assistantBotId } from './assistant-mark'
import {
  isolatesAssistantProvider,
  isolatesOutsideAssistantContext,
  noteOutsideAssistantOwnerInput,
  outsideAssistantLaunchMode,
  outsideOwnerLaunch
} from './assistant-outside-owner-launch'

export type AssistantHandover = { workspaceId: string; instanceId: string; folderId: string }
type Send = { fingerprint: string; handover?: AssistantHandover }
type ActiveInput = Send & { operationId: string; fence: number; spawnToken: string }
type SendStore = Pick<AgentSessionRecordStore, 'requireWritableRecord'>
type SessionStore = SendStore & Pick<AgentSessionRecordStore, 'getRecord' | 'readCommandReceipt'>

const sends = new WeakMap<SendStore, BoundedMap<string, Send>>()
const providerInputs = new WeakMap<SessionStore, BoundedMap<string, ActiveInput>>()
const usedProviders = new WeakSet<
  Pick<StructuredAgentSessionProviderChild, 'fence' | 'startedFor'>
>()

export function assistantProviderInputHooks(
  store: SessionStore
): Pick<
  StructuredAgentSessionDeliveryLoopDeps,
  'observesProviderInput' | 'recordProviderInput' | 'prepareProviderInput'
> {
  return {
    observesProviderInput: (sessionId) => forkCallerTokens.hasProviderLaunch(sessionId),
    prepareProviderInput: (sessionId, next, body) =>
      rememberReceiptedOwnerInput(store, sessionId, next, body),
    recordProviderInput: (sessionId, child, next, body) =>
      noteAssistantProviderInput(store, sessionId, child, next, body)
  }
}

function sendKey(sessionId: string, operationId: string): string {
  return `${sessionId}:${operationId}`
}

/** Remember a send whose authority was verified by a receipt or the native handover handler. */
export function noteAssistantSend(
  store: SendStore,
  sessionId: string,
  operationId: string,
  body: AgentJournalMessageItem,
  handover?: AssistantHandover
): void {
  let known = sends.get(store)
  if (!known) {
    known = new BoundedMap({ maxEntries: 1024 })
    sends.set(store, known)
  }
  known.set(sendKey(sessionId, operationId), {
    fingerprint: agentSessionSendBodyFingerprint(sessionId, body),
    handover
  })
}

export function usesAssistantProviderCredentials(record: AgentSessionRecord): boolean {
  if (!isolatesAssistantProvider(record)) {
    return false
  }
  const bot = forkBotOfSession(record.sessionId)
  return (
    !!bot &&
    !bot.agent &&
    bot.botId === assistantBotId() &&
    (recordedAssistantChatKind(record.sessionId) !== 'outside' || !!outsideOwnerLaunch(record))
  )
}

export function assistantProviderLaunchAppBound(record: AgentSessionRecord): boolean {
  return usesAssistantProviderCredentials(record) || isolatesOutsideAssistantContext(record)
}

export async function selectOutsideAssistantInput(
  store: SessionStore,
  record: AgentSessionRecord,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): Promise<boolean> {
  if (
    !isolatesOutsideAssistantContext(record) ||
    body.typedBy?.by !== 'host' ||
    assistantChatTainted(record.sessionId)
  ) {
    return false
  }
  await rememberReceiptedOwnerInput(store, record.sessionId, submission, body)
  const send = recordedSend(store, record.sessionId, submission, body)
  return !!send && !send.handover && !assistantChatTainted(record.sessionId)
}

export function isolatesAssistantAcpLaunch(record: AgentSessionRecord): boolean {
  return record.provider === 'antigravity' && usesAssistantProviderCredentials(record)
}

export function bindAssistantProviderLaunch(record: AgentSessionRecord, spawnToken: string): void {
  const owner = usesAssistantProviderCredentials(record)
  if (
    record.lease.reservedSpawnToken === spawnToken &&
    (owner || isolatesOutsideAssistantContext(record))
  ) {
    forkCallerTokens.bindProviderLaunch(
      record.sessionId,
      record.lease.runtimeFence,
      spawnToken,
      !owner || record.provider === 'antigravity'
    )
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
async function rememberReceiptedOwnerInput(
  store: SessionStore,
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
    noteAssistantSend(store, sessionId, operationId, body)
  }
}

function recordedSend(
  store: SessionStore,
  sessionId: string,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): Send | undefined {
  const send = sends
    .get(store)
    ?.get(sendKey(sessionId, submission.queuedMessageId ?? submission.clientMessageId))
  if (
    !send ||
    send.fingerprint !== submission.payloadFingerprint ||
    send.fingerprint !== agentSessionSendBodyFingerprint(sessionId, body) ||
    body.command
  ) {
    return undefined
  }
  return (
    send.handover
      ? body.origin === 'took-over' && !body.from && !body.automationRun && !body.memorySource
      : ownerTypedInput(body, submission.clientMessageId)
  )
    ? send
    : undefined
}

export async function assistantInputNeedsNewProvider(
  store: SessionStore,
  record: AgentSessionRecord,
  child: StructuredAgentSessionProviderChild,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): Promise<boolean> {
  if (isolatesOutsideAssistantContext(record)) {
    const owner = await selectOutsideAssistantInput(store, record, submission, body)
    return outsideAssistantLaunchMode(record, submission, owner) === 'replace'
  }
  if (
    child.startedFor === submission.clientMessageId ||
    !usesAssistantProviderCredentials(record) ||
    assistantChatTainted(record.sessionId)
  ) {
    return false
  }
  await rememberReceiptedOwnerInput(store, record.sessionId, submission, body)
  return (
    recordedSend(store, record.sessionId, submission, body) !== undefined &&
    !assistantChatTainted(record.sessionId)
  )
}

/** A different input takes away any elevated scope before that input goes to the provider. */
export function noteAssistantProviderInput(
  store: SessionStore,
  sessionId: string,
  child: Pick<StructuredAgentSessionProviderChild, 'fence' | 'startedFor'>,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem | null | undefined
): void {
  let inputs = providerInputs.get(store)
  if (body === undefined) {
    if (inputs?.get(sessionId)?.operationId !== submission.clientMessageId) {
      inputs?.delete(sessionId)
    }
    return
  }
  const lease = store.getRecord(sessionId)?.lease
  const spawnToken = lease?.ownerProcess?.spawnToken
  const { fence } = child
  if (
    !spawnToken ||
    lease.runtimeFence !== fence ||
    !forkCallerTokens.provesProviderLaunch(sessionId, fence, spawnToken) ||
    usedProviders.has(child)
  ) {
    return
  }
  usedProviders.add(child)
  const operationId = submission.clientMessageId
  const record = store.getRecord(sessionId)
  if (record && isolatesOutsideAssistantContext(record) && !outsideOwnerLaunch(record)) {
    return
  }
  const send =
    body && child.startedFor === operationId && recordedSend(store, sessionId, submission, body)
  if (!send || assistantChatTainted(sessionId)) {
    return
  }
  if (!inputs) {
    inputs = new BoundedMap({ maxEntries: 256 })
    providerInputs.set(store, inputs)
  }
  inputs.set(sessionId, { ...send, operationId, fence, spawnToken })
  if (record && outsideOwnerLaunch(record)?.operationId === operationId) {
    noteOutsideAssistantOwnerInput(sessionId, agentJournalSubmissionKey(operationId))
  }
}

export function assistantProviderInput(
  store: SessionStore,
  caller: ForkCallerGrant,
  messages: readonly AgentJournalRenderItem[],
  submissions: readonly AgentJournalSubmission[]
): ActiveInput | undefined {
  const active = providerInputs.get(store)?.get(caller.sessionId)
  const item = messages.length === 1 ? messages[0] : undefined
  if (
    !active ||
    !item ||
    caller.agent ||
    caller.botId !== assistantBotId() ||
    caller.launchFence !== active.fence ||
    !assistantProviderInputCurrent(caller.sessionId, store, active)
  ) {
    return undefined
  }
  const submission = submissions.find(
    (sent) =>
      agentJournalSubmissionKey(sent.clientMessageId) === item.itemId ||
      sent.providerItemId === item.itemId
  )
  if (submission?.clientMessageId !== active.operationId || item.body.kind !== 'message') {
    return undefined
  }
  return (active.handover ? item.body.origin === 'took-over' : typedInOrcaByOwner(item, () => true))
    ? active
    : undefined
}

export function assistantProviderInputCurrent(
  sessionId: string,
  store: SessionStore,
  active: ActiveInput
): boolean {
  const lease = store.getRecord(sessionId)?.lease
  return (
    providerInputs.get(store)?.get(sessionId) === active &&
    lease?.claimStatus === 'live' &&
    lease.runtimeFence === active.fence &&
    lease.ownerProcess?.spawnToken === active.spawnToken &&
    forkCallerTokens.provesProviderLaunch(sessionId, active.fence, active.spawnToken) &&
    !assistantChatTainted(sessionId)
  )
}
