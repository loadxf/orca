import type {
  AgentJournalMessageItem,
  AgentJournalRenderItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { typedInOrcaByOwner } from '../bots/bot-typed-in-orca'
import { forkCallerTokens, type ForkCallerGrant } from '../fork-bots/fork-caller-tokens'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { StructuredAgentSessionProviderChild } from '../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import type { StructuredAgentSessionDeliveryLoopDeps } from '../native-chat/agent-session-wire/delivery/structured-agent-session-delivery-loop-deps'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import { assistantChatTainted, assistantChatTaintTime } from './assistant-always-allow'
import { recordedAssistantChatKind } from './assistant-chat-kind'
import { assistantBotId } from './assistant-mark'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { willyDelegation } from './willy-delegation'
import { cleanWillyLaunch, taintedOwnerOpening } from './willy-clean-provider-context'
import {
  isolatesAssistantProvider,
  isolatesOutsideAssistantContext,
  noteOutsideAssistantOwnerInput,
  outsideAssistantLaunchMode,
  outsideOwnerLaunch
} from './assistant-outside-owner-launch'

import {
  consumeAssistantMailInput,
  recordedSend,
  rememberReceiptedOwnerInput,
  selectOutsideAssistantInput,
  type AssistantInputSend,
  type AssistantInputStore
} from './assistant-input-sends'
export {
  noteAssistantSend,
  noteWillyMailInput,
  noteWillyDelegatedInput,
  type AssistantHandover
} from './assistant-input-sends'

type ActiveInput = AssistantInputSend & {
  operationId: string
  fence: number
  spawnToken: string
  taintAt: number
}

const consumedOwnerInputs = new BoundedMap<string, true>({ maxEntries: 4096 })
const providerInputs = new WeakMap<AssistantInputStore, BoundedMap<string, ActiveInput>>()
const usedProviders = new WeakSet<
  Pick<StructuredAgentSessionProviderChild, 'fence' | 'startedFor'>
>()

export function assistantProviderInputHooks(
  store: AssistantInputStore
): Pick<
  StructuredAgentSessionDeliveryLoopDeps,
  'observesProviderInput' | 'recordProviderInput' | 'prepareProviderInput' | 'holdsForCleanProvider'
> {
  return {
    observesProviderInput: (sessionId) => forkCallerTokens.hasProviderLaunch(sessionId),
    prepareProviderInput: (sessionId, next, body) =>
      rememberReceiptedOwnerInput(store, sessionId, next, body),
    recordProviderInput: (sessionId, child, next, body, fresh = false) =>
      noteAssistantProviderInput(store, sessionId, child, next, body, fresh),
    holdsForCleanProvider: async (sessionId, child, next, readBody) => {
      const record = store.getRecord(sessionId)
      if (
        !Number.isFinite(assistantChatTaintTime(sessionId)) ||
        !record ||
        isolatesOutsideAssistantContext(record) ||
        child.startedFor === next.clientMessageId ||
        !usesAssistantProviderCredentials(record)
      ) {
        return false
      }
      const body = await readBody()
      return (
        body?.kind === 'message' &&
        (await taintedOwnerOpening(store, sessionId, next, body)) !== undefined
      )
    }
  }
}

export { hasAssistantProviderFence as hasWillyProviderFence } from './assistant-outside-owner-launch'

export function usesAssistantProviderCredentials(record: AgentSessionRecord): boolean {
  if (!isolatesAssistantProvider(record)) {
    return false
  }
  const bot = forkBotOfSession(record.sessionId)
  return (
    !!bot &&
    ((!bot.agent && bot.botId === assistantBotId()) ||
      willyDelegation()?.forSession(record.sessionId) !== undefined) &&
    (recordedAssistantChatKind(record.sessionId) !== 'outside' || !!outsideOwnerLaunch(record))
  )
}

export function assistantProviderLaunchAppBound(record: AgentSessionRecord): boolean {
  return usesAssistantProviderCredentials(record) || isolatesOutsideAssistantContext(record)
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

export async function assistantInputNeedsNewProvider(
  store: AssistantInputStore,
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
    !usesAssistantProviderCredentials(record)
  ) {
    return false
  }
  await rememberReceiptedOwnerInput(store, record.sessionId, submission, body)
  const send = recordedSend(store, record.sessionId, submission, body)
  return !!send && (!!send.localOwner || !assistantChatTainted(record.sessionId))
}

/** A different input takes away any elevated scope before that input goes to the provider. */
export function noteAssistantProviderInput(
  store: AssistantInputStore,
  sessionId: string,
  child: Pick<StructuredAgentSessionProviderChild, 'fence' | 'startedFor'>,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem | null | undefined,
  fresh = true
): void {
  let inputs = providerInputs.get(store)
  if (body === undefined) {
    const previous = inputs?.get(sessionId)
    if (previous && previous.operationId !== submission.clientMessageId) {
      if (previous.grant) {
        willyDelegation()?.revoke(previous.grant.id)
      }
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
  const outside = record && isolatesOutsideAssistantContext(record)
  const launch = outside ? outsideOwnerLaunch(record) : undefined
  const taintAt = assistantChatTaintTime(sessionId)
  if (outside && (launch?.operationId !== operationId || launch.taintAt !== taintAt)) {
    return
  }
  const send =
    body && child.startedFor === operationId && recordedSend(store, sessionId, submission, body)
  if (
    !send ||
    (!fresh && (send.localOwner || send.grant)) ||
    (send.localOwner &&
      Number.isFinite(taintAt) &&
      !outside &&
      cleanWillyLaunch(sessionId, spawnToken) !== taintAt) ||
    (!send.localOwner && assistantChatTainted(sessionId))
  ) {
    return
  }
  if (send.localOwner) {
    if (consumedOwnerInputs.has(send.localOwner.requestId)) {
      return
    }
    consumedOwnerInputs.set(send.localOwner.requestId, true)
  }
  if (send.mail) {
    consumeAssistantMailInput(sessionId, submission.queuedMessageId ?? operationId)
  }
  if (!inputs) {
    inputs = new BoundedMap({ maxEntries: 256 })
    providerInputs.set(store, inputs)
  }
  inputs.set(sessionId, {
    ...send,
    operationId,
    fence,
    spawnToken,
    taintAt
  })
  if (outside) {
    noteOutsideAssistantOwnerInput(sessionId, agentJournalSubmissionKey(operationId))
  }
}

export function assistantProviderInput(
  store: AssistantInputStore,
  caller: ForkCallerGrant,
  messages: readonly AgentJournalRenderItem[],
  submissions: readonly AgentJournalSubmission[]
): ActiveInput | undefined {
  const active = providerInputs.get(store)?.get(caller.sessionId)
  const item = messages.length === 1 ? messages[0] : undefined
  if (
    !active ||
    !item ||
    (!active.grant && (caller.agent || caller.botId !== assistantBotId())) ||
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
  if (active.mail) {
    return (active.grant || caller.botId === WILLY_BOT_ID) &&
      item.body.role === 'user' &&
      item.body.from
      ? active
      : undefined
  }
  return (active.handover ? item.body.origin === 'took-over' : typedInOrcaByOwner(item, () => true))
    ? active
    : undefined
}

export function assistantProviderInputCurrent(
  sessionId: string,
  store: AssistantInputStore,
  active: ActiveInput
): boolean {
  const lease = store.getRecord(sessionId)?.lease
  return (
    providerInputs.get(store)?.get(sessionId) === active &&
    lease?.claimStatus === 'live' &&
    lease.runtimeFence === active.fence &&
    lease.ownerProcess?.spawnToken === active.spawnToken &&
    forkCallerTokens.provesProviderLaunch(sessionId, active.fence, active.spawnToken) &&
    (!active.grant || willyDelegation()?.current(active.grant) === true) &&
    (active.localOwner?.expiresAt === undefined || active.localOwner.expiresAt > Date.now()) &&
    (active.localOwner
      ? assistantChatTaintTime(sessionId) === active.taintAt
      : !assistantChatTainted(sessionId) &&
        (!active.grant || assistantChatTaintTime(sessionId) === active.taintAt))
  )
}

export function hasWillyTaskInput(caller: ForkCallerGrant): boolean {
  const store = getStructuredAgentSessionHost()?.deps.store
  const active = store && providerInputs.get(store)?.get(caller.sessionId)
  return !!active?.grant && caller.launchFence === active.fence
}

export function retireWillyOwnerInput(
  store: AgentSessionRecordStore,
  sessionId: string,
  preserveTaskFence = false
): void {
  const inputs = providerInputs.get(store)
  const active = inputs?.get(sessionId)
  if (active?.grant) {
    willyDelegation()?.revoke(active.grant.id)
  }
  if (active?.localOwner || (active?.grant && !preserveTaskFence)) {
    inputs?.delete(sessionId)
  }
}
