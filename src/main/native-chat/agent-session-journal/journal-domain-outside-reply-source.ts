import { orchestrationMailNotice } from '../../../shared/agent-session/journal/agent-session-message-source'
import { isAdmissibleAgentJournalMessageBody } from '../../../shared/agent-session/journal/agent-session-journal-schemas'
import type {
  AgentJournalMessageItem,
  AgentJournalSnapshot
} from '../../../shared/agent-session/journal/agent-session-journal-types'
import { ACCEPTED_HOST_MAIL_SQL } from './database/journal-submission-window-indexes'
import { readJournalDomainOperationWindow } from './journal-domain-operation-window'
import { JournalWindowNotIndexed } from './journal-operation-window-sends'
import type { JournalSqlScope } from './journal-sql-scope'

const MAX_MAIL_DELIVERIES = 16

export type JournalOutsideReplySource = {
  floor: number
  messageId: string
  mail: AgentJournalMessageItem
  openerIds: string[]
  original: AgentJournalSnapshot
  recent: AgentJournalSnapshot | null
}

function recentReplyTurns(scope: JournalSqlScope): AgentJournalSnapshot | null {
  try {
    return readJournalDomainOperationWindow(scope, {
      latestTurns: 8,
      turnShape: true,
      indexedOnly: true
    }).snapshot
  } catch (error) {
    if (error instanceof JournalWindowNotIndexed) {
      return null
    }
    throw error
  }
}

/** Read the immutable source of a visible, accepted mail delivery in this context. */
export function readJournalOutsideReplySource(
  scope: JournalSqlScope,
  floor: number
): JournalOutsideReplySource | null {
  const rows = scope.db
    .prepare(`SELECT message_id,item_id,provider_item_id,admission_body_json
    FROM journal_submission_attempts INDEXED BY journal_submission_accepted_host_mail
    WHERE session_id=? AND epoch=? AND submitted_sequence>? AND ${ACCEPTED_HOST_MAIL_SQL}
    ORDER BY submitted_sequence,ordinal LIMIT ?`)
    .all(...scope.prefix, floor, MAX_MAIL_DELIVERIES + 1)
  if (rows.length > MAX_MAIL_DELIVERIES) {
    return null
  }
  const visible = scope.db.prepare(`SELECT 1 FROM journal_items
    WHERE session_id=? AND epoch=? AND hidden=0 AND sequence>? AND item_id IN (?,?) LIMIT 1`)
  let chosen: {
    messageId: string
    operationId: string
    mail: AgentJournalMessageItem
    openerIds: string[]
  } | null = null
  for (const row of rows) {
    if (!visible.get(...scope.prefix, floor, row.item_id, row.provider_item_id)) {
      continue
    }
    const mail: unknown = row.admission_body_json ? scope.decode(row.admission_body_json) : null
    if (!isAdmissibleAgentJournalMessageBody(mail) || mail.role !== 'user') {
      return null
    }
    const notice = orchestrationMailNotice(mail.from)
    const ids = new Set(notice?.messages.map(({ messageId }) => messageId))
    const messageId = ids.values().next().value
    if (
      ids.size !== 1 ||
      !messageId ||
      !/^msg_[a-z0-9]+$/.test(messageId) ||
      (chosen && chosen.messageId !== messageId)
    ) {
      return null
    }
    chosen ??= {
      messageId,
      operationId: String(row.message_id),
      mail,
      openerIds: [row.item_id, row.provider_item_id].flatMap((id) =>
        typeof id === 'string' ? [id] : []
      )
    }
  }
  if (!chosen) {
    return null
  }
  const { operationId, ...source } = chosen
  return {
    ...source,
    floor,
    original: readJournalDomainOperationWindow(scope, {
      operationIds: [operationId],
      turnShape: true,
      throughAnchoredTurns: true
    }).snapshot,
    recent: recentReplyTurns(scope)
  }
}
