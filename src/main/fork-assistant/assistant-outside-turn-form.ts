import type { AgentJournalCursor } from '../../shared/agent-session/journal/agent-session-journal-identity'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { orchestrationMailNotice } from '../../shared/agent-session/journal/agent-session-message-source'
import { structuredAgentSessionTurnReply } from '../../shared/agent-session/requests/structured-agent-session-turn-reply'
import type { JournalSqlReads } from '../native-chat/agent-session-journal/journal-sql-reads'
import { readOutsideForm } from './assistant-outside-form'

function isOutsideTurnInput({ body }: AgentJournalRenderItem): boolean {
  if (
    body.kind !== 'message' ||
    body.role !== 'user' ||
    body.asker?.role === 'owner' ||
    body.carriedAskers?.some((asker) => asker?.role === 'owner')
  ) {
    return false
  }
  const notice = orchestrationMailNotice(body.from)
  if (notice?.messages.length && !notice.itemOwner) {
    return true
  }
  if (body.origin === 'connector') {
    return !!body.connectorDelivery && body.asker?.role === 'member'
  }
  const eventAsker = body.origin === 'automation-run' ? body.automationRun?.event?.asker : undefined
  return eventAsker === 'member' || eventAsker === 'other'
}

export function deliveredOutsideMail(messages: readonly AgentJournalRenderItem[]) {
  const [message, other] = messages
  const body = message?.body
  if (other || body?.kind !== 'message' || body.role !== 'user') {
    return null
  }
  const notice = orchestrationMailNotice(body.from)
  const [source, anotherSource] = notice?.messages ?? []
  return notice && source && !anotherSource
    ? { id: source.messageId, mailbox: notice.mailbox }
    : null
}

export async function readOutsideTurnForm(
  reads: Pick<JournalSqlReads, 'operationWindow' | 'turnAttribution'>,
  turnId: string,
  cursor: AgentJournalCursor
) {
  const attribution = await reads.turnAttribution(turnId, cursor.sequence)
  const { turnItemId, opener, messages } = attribution
  if (
    attribution.cursor.epoch !== cursor.epoch ||
    attribution.cursor.sequence < cursor.sequence ||
    !turnItemId ||
    !opener ||
    !messages ||
    messages[0]?.itemId !== opener.itemId ||
    !messages.every(isOutsideTurnInput)
  ) {
    return null
  }
  const { snapshot } = await reads.operationWindow({
    turnIds: [turnId],
    itemIds: [turnItemId],
    anchorsOnly: true,
    withoutTurnAhead: true,
    withoutToolOutput: true
  })
  if (snapshot.cursor.epoch !== cursor.epoch || snapshot.cursor.sequence < cursor.sequence) {
    return null
  }
  const { botProse, toolsRan } = structuredAgentSessionTurnReply(
    snapshot.items.filter((item) => item.sequence <= cursor.sequence),
    turnItemId
  )
  return !toolsRan && botProse.trim()
    ? { form: readOutsideForm(botProse), mail: deliveredOutsideMail(messages) }
    : null
}
