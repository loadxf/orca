import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import type { SqlAgentSessionJournal } from '../native-chat/agent-session-journal/journal-sql-store'
import type { StructuredAgentSessionDeliveryLoopDeps } from '../native-chat/agent-session-wire/delivery/structured-agent-session-delivery-loop-deps'
import { assistantProviderInputHooks, selectOutsideAssistantInput } from './assistant-owner-input'
import { assistantOutsideOwnerReplyContext } from './assistant-outside-owner-reply-context'
import {
  withProviderDiagnostic,
  providerDiagnostic
} from '../../shared/agent-session/failures/agent-session-failure'
import {
  bindOutsideAssistantLaunch,
  hasRestrictedOutsideProviderContext,
  isolatesOutsideAssistantContext,
  outsideAssistantLaunchMode
} from './assistant-outside-owner-launch'

export function assistantOutsideDeliveryHooks(
  store: AgentSessionRecordStore,
  journalOf: (sessionId: string) => SqlAgentSessionJournal | undefined
): Pick<
  StructuredAgentSessionDeliveryLoopDeps,
  'outsideInputMode' | 'observesProviderInput' | 'recordProviderInput' | 'prepareProviderInput'
> {
  return {
    ...assistantProviderInputHooks(store),
    outsideInputMode: async (sessionId, next) => {
      const record = store.getRecord(sessionId)
      const journal = journalOf(sessionId)
      if (!record || !journal || !isolatesOutsideAssistantContext(record)) {
        return undefined
      }
      const body = await journal.reads.itemBody(agentJournalSubmissionKey(next.clientMessageId))
      const owner =
        body?.kind === 'message' && (await selectOutsideAssistantInput(store, record, next, body))
      if (body?.kind === 'message' && body.typedBy?.by === 'host' && !owner) {
        return 'unproved'
      }
      return outsideAssistantLaunchMode(record, next, owner)
    }
  }
}

/** Called in the session lane, after the old lease released and before the reserved child starts. */
export async function prepareOutsideAssistantProviderContext(
  store: AgentSessionRecordStore,
  record: AgentSessionRecord,
  journal: SqlAgentSessionJournal | undefined,
  operationId: string | undefined,
  now: number,
  keptProvider: () => boolean
): Promise<AgentSessionRecord> {
  if (!isolatesOutsideAssistantContext(record)) {
    return record
  }
  const { sessionId, lease } = record
  if (!lease.reservedSpawnToken) {
    throw new Error('The assistant needs a fresh provider process for this chat.')
  }
  const restricted = hasRestrictedOutsideProviderContext(record)
  if (keptProvider()) {
    if (!restricted) {
      throw withProviderDiagnostic(
        new Error('Unknown kept provider context'),
        providerDiagnostic(
          'Stop this chat’s existing agent and send again. Orca could not verify that the kept session was restricted.',
          'person'
        )
      )
    }
    // The kept writer retains its restriction. Delivery can retire it before handing over owner text.
    bindOutsideAssistantLaunch(record)
    return record
  }
  const submission = operationId && journal ? await journal.reads.submission(operationId) : null
  const body =
    operationId && journal
      ? await journal.reads.itemBody(agentJournalSubmissionKey(operationId))
      : null
  const owner =
    submission?.dispatchState === 'pending' &&
    body?.kind === 'message' &&
    (await selectOutsideAssistantInput(store, record, submission, body))
  if (!owner && restricted) {
    bindOutsideAssistantLaunch(record)
    return record
  }
  const replyContext =
    owner && journal
      ? await assistantOutsideOwnerReplyContext(
          await journal.reads.outsideReplySource(),
          (prior, body) => selectOutsideAssistantInput(store, record, prior, body)
        )
      : null
  const fresh = await store.updateRecord(sessionId, {
    kind: 'fresh-provider-context',
    fence: lease.runtimeFence,
    spawnToken: lease.reservedSpawnToken,
    outsideOwner: owner,
    now
  })
  bindOutsideAssistantLaunch(fresh, owner && submission ? { submission, replyContext } : undefined)
  return fresh
}
