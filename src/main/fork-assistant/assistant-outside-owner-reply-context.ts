import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { orchestrationMailNotice } from '../../shared/agent-session/journal/agent-session-message-source'
import type {
  AgentJournalMessageItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import {
  readAgentJournalTurn,
  readAgentJournalTurnOutcome
} from '../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import { untrustedContent } from '../../shared/quoted-text-fence'
import { isRootTurnRecord, turnMessages } from '../bots/bot-turn-messages'
import type { JournalOperationWindow } from '../native-chat/agent-session-journal/journal-domain-operation-window'
import { readOutsideForm } from './assistant-outside-form'

const REPLY_RULE =
  'Orca verified the current message as a direct owner turn in this outside chat. Use the current request and normal approval rules. Short assent or an ambiguous instruction to proceed does not authorize sending, acting on a proposal, or approving anything. Ask a brief clarification in this tab if the target or proposed answer is unclear.'
const UNCERTAIN_TARGET =
  'Orca could not establish a single reply target in this tab. If the owner asks to reply, clarify which message they mean before sending.'

function messageText(body: AgentJournalMessageItem): string {
  return body.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n')
}

function excerpt(text: string, limit: number): string {
  if (text.length <= limit) {
    return text
  }
  const half = Math.floor(limit / 2)
  return `${text.slice(0, half)}\n[Middle omitted]\n${text.slice(-half)}`
}

/** The journal supplies reference material for a fresh provider. Historical rows confer no authority. */
export async function assistantOutsideOwnerReplyContext(
  { snapshot: { items, submissions }, complete }: JournalOperationWindow,
  isOwner: (submission: AgentJournalSubmission, body: AgentJournalMessageItem) => Promise<boolean>
): Promise<string> {
  if (!complete) {
    return [REPLY_RULE, UNCERTAIN_TARGET].join(' ')
  }
  const accepted = new Map<string, AgentJournalSubmission>()
  for (const submission of submissions) {
    if (submission.dispatchState === 'accepted') {
      for (const key of [
        agentJournalSubmissionKey(submission.clientMessageId),
        submission.providerItemId
      ]) {
        if (key !== null && !accepted.has(key)) {
          accepted.set(key, submission)
        }
      }
    }
  }
  const mailItems = new Set<string>()
  const deliveries = new Map<string, string>()
  for (const { itemId, body } of items) {
    const submission = accepted.get(itemId)
    if (
      submission?.origin !== 'host' ||
      submission.source?.kind !== 'agent' ||
      body.kind !== 'message' ||
      body.role !== 'user'
    ) {
      continue
    }
    const notice = orchestrationMailNotice(body.from)
    if (!notice) {
      continue
    }
    if (
      notice.messages.length === 0 ||
      notice.messages.some((mail) => !/^msg_[a-z0-9]+$/.test(mail.messageId))
    ) {
      return [REPLY_RULE, UNCERTAIN_TARGET].join(' ')
    }
    mailItems.add(itemId)
    const text = body.blocks.find((block) => block.type === 'text')?.text ?? ''
    for (const mail of notice.messages) {
      const fields = mail.content
        ? [
            excerpt(text.slice(...mail.content.subject), 240),
            mail.content.body && excerpt(text.slice(...mail.content.body), 1600)
          ]
        : []
      if (!deliveries.get(mail.messageId)) {
        deliveries.set(mail.messageId, fields.filter(Boolean).join('\n'))
      }
    }
  }
  const target = deliveries.entries().next().value
  if (deliveries.size !== 1 || !target) {
    return [REPLY_RULE, UNCERTAIN_TARGET].join(' ')
  }
  const [messageId, mail] = target
  const turns = items.filter(isRootTurnRecord)
  const inputs = turnMessages(items, submissions, turns)
  const responses = new Map<string, string[]>()
  for (const { body, turnScope, recovered } of items) {
    if (
      body.kind !== 'message' ||
      body.role !== 'assistant' ||
      turnScope?.kind !== 'turn' ||
      recovered
    ) {
      continue
    }
    const id = turnScope.turnItemId
    const snippets = responses.get(id) ?? []
    snippets.push(messageText(body))
    responses.set(id, snippets)
  }
  let sawMailTurn = false
  const originals = new Map<string, string>()
  const followUps: string[] = []
  for (const [index, turn] of turns.entries()) {
    const [input, ...steers] = inputs[index] ?? []
    if (
      !input ||
      steers.length ||
      readAgentJournalTurnOutcome(readAgentJournalTurn(turn.body)) !== 'success'
    ) {
      continue
    }
    const response = responses.get(turn.itemId)?.join('\n').trim() ?? ''
    if (mailItems.has(input.itemId)) {
      sawMailTurn = true
      if (response.length > 8000) {
        continue
      }
      const { reply, summary } = readOutsideForm(response)
      for (const [label, value] of [
        ['Assistant draft for the received mail', reply],
        ['Assistant recommendation about the received mail', summary]
      ] as const) {
        if (value && value.length <= 1800) {
          originals.set(label, value)
        }
      }
      continue
    }
    const prior = accepted.get(input.itemId)
    const { body } = input
    if (
      sawMailTurn &&
      response &&
      response.length <= 1800 &&
      body.kind === 'message' &&
      prior &&
      (await isOwner(prior, body))
    ) {
      followUps.push(
        [
          untrustedContent('Earlier owner message', excerpt(messageText(body), 320)),
          untrustedContent('Earlier assistant answer', response)
        ].join('\n')
      )
    }
  }
  return [
    `This tab contains received Orca mail ${messageId}. If the owner explicitly asks to send an answer to it, use orchestration reply --id ${messageId} without --from, as the current chat caller. ${REPLY_RULE}`,
    mail && untrustedContent('Received mail excerpt', mail),
    ...Array.from(originals, ([label, value]) => untrustedContent(label, value)),
    ...followUps.slice(-2)
  ]
    .filter(Boolean)
    .join('\n\n')
}
