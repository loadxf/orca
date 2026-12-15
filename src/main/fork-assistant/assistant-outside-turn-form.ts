import type { AgentJournalCursor } from '../../shared/agent-session/journal/agent-session-journal-identity'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { orchestrationMailNotice } from '../../shared/agent-session/journal/agent-session-message-source'
import { structuredAgentSessionTurnReply } from '../../shared/agent-session/requests/structured-agent-session-turn-reply'
import type { JournalSqlReads } from '../native-chat/agent-session-journal/journal-sql-reads'
import { readOutsideForm } from './assistant-outside-form'
import type { OutsideConnectorTarget } from './assistant-draft-connector'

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
    return (
      Boolean(body.connectorDelivery || body.connectorConversation) && body.asker?.role === 'member'
    )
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

function deliveredOutsideConnector(
  messages: readonly AgentJournalRenderItem[]
): OutsideConnectorTarget | null {
  const [opener, other] = messages
  const body = opener?.body
  const delivery =
    body?.kind === 'message' && body.origin === 'connector' ? body.connectorDelivery : undefined
  if (
    !opener ||
    other ||
    !delivery ||
    delivery.carried?.length ||
    delivery.conversation.source !== 'slack'
  ) {
    return null
  }
  const { account, conversation, deliveryId } = delivery
  return { account, conversation, deliveryId, openedAt: opener.observedAt }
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
  if (toolsRan || !botProse.trim()) {
    return null
  }
  const mail = deliveredOutsideMail(messages)
  const connector = deliveredOutsideConnector(messages)
  return {
    form: readOutsideForm(botProse),
    openerItemId: opener.itemId,
    mail: connector ? null : mail,
    connector: mail ? null : connector
  }
}
