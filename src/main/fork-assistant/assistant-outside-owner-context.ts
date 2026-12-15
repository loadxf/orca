import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import type { SqlAgentSessionJournal } from '../native-chat/agent-session-journal/journal-sql-store'
import type { StructuredAgentSessionDeliveryLoopDeps } from '../native-chat/agent-session-wire/delivery/structured-agent-session-delivery-loop-deps'
import { assistantProviderInputHooks } from './assistant-owner-input'
import { selectOutsideAssistantInput } from './assistant-input-sends'
import { assistantChatTaintTime } from './assistant-always-allow'
import { assistantOutsideOwnerReplyContext } from './assistant-outside-owner-reply-context'
import { forkBotOfSession, forkSessionOrchestrationDb } from '../fork-bots/fork-session-bot'
import {
  outsideMailDraftRefusal,
  outsideMailTarget,
  OUTSIDE_REPLY_ALREADY_SENT
} from './assistant-draft-mail'
import { orchestrationMailNotice } from '../../shared/agent-session/journal/agent-session-message-source'
import type { JournalOutsideReplySource } from '../native-chat/agent-session-journal/journal-domain-outside-reply-source'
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

function alreadyReplied(sessionId: string, source: JournalOutsideReplySource | null): boolean {
  const notice = source && orchestrationMailNotice(source.mail.from)
  const db = forkSessionOrchestrationDb()
  const bot = forkBotOfSession(sessionId)
  if (!source || !notice || !db || !bot || bot.agent) {
    return false
  }
  const original = db.getMessageById(source.messageId)
  const target = outsideMailTarget(db, { id: source.messageId, mailbox: notice.mailbox })
  return (
    outsideMailDraftRefusal(db, original, { ...target, sessionId, botId: bot.botId }) ===
    OUTSIDE_REPLY_ALREADY_SENT
  )
}

export function assistantOutsideDeliveryHooks(
  store: AgentSessionRecordStore,
  journalOf: (sessionId: string) => SqlAgentSessionJournal | undefined
): Pick<
  StructuredAgentSessionDeliveryLoopDeps,
  | 'outsideInputMode'
  | 'observesProviderInput'
  | 'recordProviderInput'
  | 'prepareProviderInput'
  | 'holdsForCleanProvider'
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
  keptProvider: () => boolean,
  retireKept: () => Promise<'retired' | 'unread' | 'unavailable'>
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
    if (restricted) {
      // The kept writer retains its restriction. Delivery can retire it before handing over owner text.
      bindOutsideAssistantLaunch(record)
      return record
    }
    const retirement = await retireKept()
    if (retirement !== 'retired') {
      throw withProviderDiagnostic(
        new Error('Unknown kept provider context'),
        providerDiagnostic(
          retirement === 'unread'
            ? 'This chat’s previous agent has unread output on this Orca instance. Orca leaves that output in place. After the agent exits, send here again to start a fresh context. The earlier output may not appear in this chat.'
            : 'Orca could not safely retire this chat’s previous agent. Reconnect to the instance that owns it or wait for it to exit, then send here again.',
          'person'
        )
      )
    }
  }
  const taintAt = assistantChatTaintTime(sessionId)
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
  const source = owner && journal ? await journal.reads.outsideReplySource() : null
  const replyContext = owner
    ? await assistantOutsideOwnerReplyContext(
        source,
        (prior, body) => selectOutsideAssistantInput(store, record, prior, body),
        alreadyReplied(sessionId, source)
      )
    : null
  const fresh = await store.updateRecord(sessionId, {
    kind: 'fresh-provider-context',
    fence: lease.runtimeFence,
    spawnToken: lease.reservedSpawnToken,
    outsideOwner: owner,
    now
  })
  bindOutsideAssistantLaunch(
    fresh,
    owner && submission ? { submission, replyContext, taintAt } : undefined
  )
  return fresh
}
