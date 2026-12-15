// Settle mail targeting an archived chat as undeliverable and notify its sender without bounce loops.
import {
  formatOrcaSessionAddress,
  isOrcaSessionId,
  parseOrcaSessionAddress
} from '../../../../../shared/agent-session/identity/orca-session-address'
import { ORCA_SESSION_ADDRESS_PREFIX } from '../../../../../shared/agent-session/identity/orca-session-address-prefix'
import { BOT_ITEM_MAIL_SENDER } from '../../../../../shared/bots/bot-item-mail-sender'
import { createChatOrcaSessionIdResolver } from '../../addressing/session-lineage/canonical-orca-session-id'
import { readAgentSessionRecordStore } from '../../addressing/session-lineage/structured-session-lineage'
import type { StructuredMailSendRow } from '../../db/messages/structured-mail-send-store'
import type { OrchestrationDb } from '../../db/orchestration-db'
import type { MessageRow } from '../../db/orchestration-records'
import { chatAssigneeSessionId } from '../../workers/lifecycle/chat-assignee'
import { structuredSessionMailReach } from '../routing/structured-session-mail-address'
import { handleLessCoordinatorSessionId } from '../routing/structured-session-mail-target'
import {
  selectOrchestrationPointerBatch,
  type OrchestrationMessageWaiter
} from '../terminal-pointer/mailbox-pointer-eligibility'
import {
  archivedSessionInLineage,
  resolveArchivedMailboxSession
} from './structured-mail-archived-target'

export { resolveArchivedMailboxSession }

const NON_BOUNCEABLE_TYPES = new Set(['heartbeat'])
const SYSTEM_SENDERS = new Set(['', 'unknown', 'orca', 'system', BOT_ITEM_MAIL_SENDER])
const ARCHIVED_MAIL_TAKER = { kind: 'dropped' as const, why: 'chat-archived' }

export function isUndeliverableBouncePayload(payload: string | null | undefined): boolean {
  if (!payload) {
    return false
  }
  try {
    const parsed: unknown = JSON.parse(payload)
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      'undeliverableBounce' in parsed &&
      parsed.undeliverableBounce === true
    )
  } catch {
    return false
  }
}

type BounceTarget = { to: string; runId: string | undefined }

function resolveBounceTarget(args: {
  db: OrchestrationDb
  mailboxHandle: string
  targetSessionId: string
  message: MessageRow
  isArchived?: (sessionId: string) => boolean
}): BounceTarget | null {
  const { db, mailboxHandle, targetSessionId, message, isArchived } = args
  if (NON_BOUNCEABLE_TYPES.has(message.type) || isUndeliverableBouncePayload(message.payload)) {
    return null
  }
  const from = message.from_handle.trim()
  if (SYSTEM_SENDERS.has(from) || from.startsWith('orca:') || from === mailboxHandle) {
    return null
  }
  // Pending worker asks and bot question requests receive their own reconciler notice from the drop taker.
  if (
    db.getQuestionRaw?.(message.id)?.status === 'pending' ||
    db.getBotRequest?.(message.id)?.purpose === 'question'
  ) {
    return null
  }

  const resolveRoot = createChatOrcaSessionIdResolver()
  const targetRoot = resolveRoot(targetSessionId)
  const store = readAgentSessionRecordStore()
  const sessionUnreachableOrSelf = (candidateId: string): boolean => {
    if (candidateId === targetSessionId || resolveRoot(candidateId) === targetRoot) {
      return true
    }
    if (isArchived && archivedSessionInLineage(candidateId, isArchived) !== null) {
      return true
    }
    if (!store) {
      return false
    }
    const record = store.getRecord(candidateId)
    if (!record) {
      return true
    }
    const reach = structuredSessionMailReach(store, record, db)
    if (reach.kind === 'ended') {
      return true
    }
    if (reach.kind === 'reachable') {
      return (
        reach.session.sessionId === targetSessionId ||
        resolveRoot(reach.session.sessionId) === targetRoot ||
        (isArchived?.(reach.session.sessionId) ?? false)
      )
    }
    return false
  }

  if (from.startsWith('dispatch:')) {
    const dispatch = db.getDispatchContextById?.(from.slice('dispatch:'.length))
    if (!dispatch || (dispatch.status !== 'pending' && dispatch.status !== 'dispatched')) {
      return null
    }
    const assigneeChat = dispatch.assignee_handle
      ? chatAssigneeSessionId(dispatch.assignee_handle)
      : null
    if (assigneeChat && sessionUnreachableOrSelf(assigneeChat)) {
      return null
    }
    return { to: from, runId: dispatch.run_id }
  }

  if (from.startsWith('run:')) {
    const run = db.getRun?.(from.slice('run:'.length))
    if (!run) {
      return null
    }
    const coordinator = handleLessCoordinatorSessionId(run)
    if (coordinator && sessionUnreachableOrSelf(coordinator)) {
      return null
    }
    return { to: from, runId: run.id }
  }

  if (from.startsWith(ORCA_SESSION_ADDRESS_PREFIX) || isOrcaSessionId(from)) {
    const senderSessionId = from.startsWith(ORCA_SESSION_ADDRESS_PREFIX)
      ? parseOrcaSessionAddress(from)
      : from
    if (
      !senderSessionId ||
      !isOrcaSessionId(senderSessionId) ||
      sessionUnreachableOrSelf(senderSessionId)
    ) {
      return null
    }
    return { to: formatOrcaSessionAddress(senderSessionId), runId: message.run_id }
  }

  const activeSenderDispatch = db.findActiveDispatchForAssignee?.(
    from,
    message.sender_pane_key ?? undefined
  )
  if (activeSenderDispatch) {
    return { to: `dispatch:${activeSenderDispatch.id}`, runId: activeSenderDispatch.run_id }
  }

  return { to: from, runId: message.run_id }
}

/** Retires undeliverable mail for an archived chat and emits a visible bounce back to eligible senders. */
export function settleArchivedMailUndeliverable(args: {
  db: OrchestrationDb
  mailboxHandle: string
  sessionId: string
  members: readonly MessageRow[]
  attempts?: readonly StructuredMailSendRow[]
  isArchived?: (sessionId: string) => boolean
  notifyBounce: (mailboxHandle: string, messageType: string) => void
}): number {
  const { db, mailboxHandle, sessionId, members, attempts, isArchived, notifyBounce } = args
  const attemptByMessageId = new Map(
    (attempts ?? []).map((attempt) => [attempt.message_id, attempt] as const)
  )
  const bounces: { to: string; type: string }[] = []
  let retiredCount = 0

  try {
    for (const message of members) {
      const attempt = attemptByMessageId.get(message.id)
      const target = resolveBounceTarget({
        db,
        mailboxHandle,
        targetSessionId: sessionId,
        message,
        isArchived
      })
      const bounceInput = target
        ? {
            from: 'orca',
            to: target.to,
            subject: `Undeliverable: ${message.subject}`,
            body: `Your message (${message.id}) to ${mailboxHandle} could not be delivered because the target chat (${sessionId}) is archived. Unarchive the chat before sending again.`,
            type: 'escalation' as const,
            priority: 'high' as const,
            replyTo: message.id,
            threadId: message.thread_id ?? message.id,
            runId: target.runId,
            payload: JSON.stringify({
              undeliverableBounce: true,
              reason: 'target_chat_archived',
              originalMessageId: message.id,
              targetMailbox: mailboxHandle,
              targetSessionId: sessionId
            })
          }
        : null

      // Retire the original and insert its bounce in one savepoint so a write error never drops the bounce silently.
      db.db.exec('SAVEPOINT settle_archived_mail_bounce')
      try {
        let retired: boolean
        if (attempt) {
          retired = db.retireStructuredMailSend(attempt, { read: true, taker: ARCHIVED_MAIL_TAKER })
        } else if (db.areUnreadMessages(mailboxHandle, [message.id])) {
          db.markAsReadAndDelivered([message.id], ARCHIVED_MAIL_TAKER)
          retired = true
        } else {
          retired = false
        }
        if (!retired) {
          db.db.exec('RELEASE settle_archived_mail_bounce')
          continue
        }
        const bounce = bounceInput ? db.insertMessage(bounceInput) : null
        db.db.exec('RELEASE settle_archived_mail_bounce')
        retiredCount += 1
        if (bounce) {
          bounces.push({ to: bounce.to_handle, type: bounce.type })
        }
      } catch (error) {
        if (db.db.isTransaction) {
          db.db.exec('ROLLBACK TO settle_archived_mail_bounce')
          db.db.exec('RELEASE settle_archived_mail_bounce')
        }
        throw error
      }
    }
  } finally {
    for (const bounce of bounces) {
      queueMicrotask(() => notifyBounce(bounce.to, bounce.type))
    }
  }
  return retiredCount
}

/** Drain unread mail for an archived mailbox that no live chat resolves to, bouncing each eligible message. */
export function settleArchivedMailboxBatch(args: {
  db: OrchestrationDb
  mailboxHandle: string
  sessionId: string
  waiters: ReadonlySet<OrchestrationMessageWaiter> | undefined
  reservedTypes: ReadonlySet<string> | undefined
  isArchived?: (sessionId: string) => boolean
  notifyBounce: (mailboxHandle: string, messageType: string) => void
}): void {
  const { db, mailboxHandle, sessionId, waiters, reservedTypes, isArchived, notifyBounce } = args
  for (;;) {
    const selected = selectOrchestrationPointerBatch({
      db,
      mailboxHandle,
      waiters,
      reservedTypes
    }).messages
    if (selected.length === 0) {
      return
    }
    const retired = settleArchivedMailUndeliverable({
      db,
      mailboxHandle,
      sessionId,
      members: selected,
      isArchived,
      notifyBounce
    })
    if (retired === 0) {
      return
    }
  }
}

export function bounceNotifierFor(deps: {
  notifyBounce?: (mailboxHandle: string, messageType: string) => void
  redeliver: (mailboxHandle: string) => void
}): (mailboxHandle: string, messageType: string) => void {
  return (handle, type) =>
    deps.notifyBounce ? deps.notifyBounce(handle, type) : deps.redeliver(handle)
}

/** Settle unread mail for an unresolved mailbox when its chat is archived; returns true if archived. */
export function settleArchivedMailboxIfNeeded(
  ctx: {
    deps: {
      getMessageWaiters: (
        mailboxHandle: string
      ) => ReadonlySet<OrchestrationMessageWaiter> | undefined
      host: { isArchived?: (sessionId: string) => boolean }
      notifyBounce?: (mailboxHandle: string, messageType: string) => void
    }
    redeliver: (mailboxHandle: string) => void
  },
  db: OrchestrationDb,
  mailboxHandle: string,
  reservedTypes: ReadonlySet<string> | undefined
): boolean {
  const archived = resolveArchivedMailboxSession(mailboxHandle, db, ctx.deps.host.isArchived)
  if (!archived) {
    return false
  }
  settleArchivedMailboxBatch({
    db,
    mailboxHandle,
    sessionId: archived,
    waiters: ctx.deps.getMessageWaiters(mailboxHandle),
    reservedTypes,
    isArchived: ctx.deps.host.isArchived,
    notifyBounce: bounceNotifierFor({
      notifyBounce: ctx.deps.notifyBounce,
      redeliver: ctx.redeliver
    })
  })
  return true
}
