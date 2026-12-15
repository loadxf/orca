import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import type { SqlAgentSessionJournal } from '../native-chat/agent-session-journal/journal-sql-store'
import type { StructuredAgentSessionDeliveryLoopDeps } from '../native-chat/agent-session-wire/delivery/structured-agent-session-delivery-loop-deps'
import { assistantProviderInputHooks, selectOutsideAssistantInput } from './assistant-owner-input'
import { assistantOutsideOwnerReplyContext } from './assistant-outside-owner-reply-context'
import {
  bindOutsideAssistantLaunch,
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
  if (!lease.reservedSpawnToken || keptProvider()) {
    throw new Error('The assistant needs a fresh provider process for this chat.')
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
  const contextRows =
    owner && journal
      ? await journal.reads.operationWindow({ latestTurns: 8, turnShape: true })
      : null
  const replyContext = contextRows
    ? await assistantOutsideOwnerReplyContext(contextRows, (prior, body) =>
        selectOutsideAssistantInput(store, record, prior, body)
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
