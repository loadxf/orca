import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { orchestrationMailNotice } from '../../shared/agent-session/journal/agent-session-message-source'
import type {
  AgentJournalMessageItem,
  AgentJournalSnapshot,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import {
  readAgentJournalTurn,
  readAgentJournalTurnOutcome
} from '../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import { untrustedContent } from '../../shared/quoted-text-fence'
import { isRootTurnRecord, turnMessages } from '../bots/bot-turn-messages'
import type { JournalOutsideReplySource } from '../native-chat/agent-session-journal/journal-domain-outside-reply-source'
import { readOutsideForm } from './assistant-outside-form'

const REPLY_RULE =
  'Orca verified the current message as a direct owner turn in this outside chat. Use the current request and normal approval rules. Short assent or an ambiguous instruction to proceed does not authorize sending, acting on a proposal, or approving anything. If a proposal is pending, point to its inline Approve or Decline control in this chat. Ask a brief clarification here if the target or answer is unclear.'
const UNCERTAIN_TARGET =
  'Orca could not establish a single reply target in this tab, so no exact earlier draft is available here. If the owner asks to reply, clarify which message they mean before sending.'
const EXACT_DRAFT_LIMIT = 2500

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

function* completedResponses(snapshot: AgentJournalSnapshot | null, floor: number) {
  if (!snapshot) {
    return
  }
  const { items, submissions } = snapshot
  const turns = items.filter(isRootTurnRecord)
  const inputs = turnMessages(items, submissions, turns)
  const responses = new Map<string, string[]>()
  for (const { body, turnScope, recovered, sequence } of items) {
    if (
      sequence <= floor ||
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
  for (const [index, turn] of turns.entries()) {
    const [input, ...steers] = inputs[index] ?? []
    if (
      !input ||
      input.sequence <= floor ||
      steers.length ||
      readAgentJournalTurnOutcome(readAgentJournalTurn(turn.body)) !== 'success'
    ) {
      continue
    }
    yield { input, response: responses.get(turn.itemId)?.join('\n').trim() ?? '' }
  }
}

/** The journal supplies reference material for a fresh provider. Historical rows confer no authority. */
export async function assistantOutsideOwnerReplyContext(
  source: JournalOutsideReplySource | null,
  isOwner: (submission: AgentJournalSubmission, body: AgentJournalMessageItem) => Promise<boolean>,
  replied: boolean
): Promise<string> {
  if (!source) {
    return [REPLY_RULE, UNCERTAIN_TARGET].join(' ')
  }
  const { messageId, mail, openerIds, original, recent, floor } = source
  const notice = orchestrationMailNotice(mail.from)
  const content = notice?.messages.find((message) => message.messageId === messageId)?.content
  const text = mail.blocks.find((block) => block.type === 'text')?.text ?? ''
  const mailExcerpt = content
    ? [
        excerpt(text.slice(...content.subject), 240),
        content.body && excerpt(text.slice(...content.body), 1600)
      ]
        .filter(Boolean)
        .join('\n')
    : ''
  const previous = [...completedResponses(original, floor)].find(({ input }) =>
    openerIds.includes(input.itemId)
  )
  const form =
    previous && previous.response.length <= 16000 ? readOutsideForm(previous.response) : null
  const draft = form?.reply
  const draftContext = !draft
    ? 'The exact previously proposed answer is unavailable. Do not reconstruct it and send it as the earlier proposal.'
    : draft.length > EXACT_DRAFT_LIMIT
      ? [
          'The earlier draft is truncated below. Do not send this excerpt or a reconstruction as the earlier proposal. Ask the owner to review the full text here.',
          untrustedContent('Truncated assistant draft', excerpt(draft, EXACT_DRAFT_LIMIT))
        ].join('\n')
      : untrustedContent('Assistant draft for the received mail', draft)
  const accepted = new Map<string, AgentJournalSubmission>()
  for (const submission of recent?.submissions ?? []) {
    if (submission.dispatchState !== 'accepted') {
      continue
    }
    for (const id of [
      agentJournalSubmissionKey(submission.clientMessageId),
      submission.providerItemId
    ]) {
      if (id !== null && !accepted.has(id)) {
        accepted.set(id, submission)
      }
    }
  }
  const followUps: string[] = []
  for (const { input, response } of completedResponses(recent, floor)) {
    const prior = accepted.get(input.itemId)
    if (
      previous &&
      input.sequence > previous.input.sequence &&
      response &&
      input.body.kind === 'message' &&
      prior &&
      (await isOwner(prior, input.body))
    ) {
      followUps.push(
        [
          untrustedContent('Earlier owner message', excerpt(messageText(input.body), 320)),
          untrustedContent('Earlier assistant answer', excerpt(response, 1800))
        ].join('\n')
      )
    }
  }
  return [
    `This tab contains received Orca mail ${messageId}. ${REPLY_RULE}`,
    replied
      ? `Orca verified that a reply to this mail was already sent. If the owner explicitly requests a new follow-up, use orchestration reply --id ${messageId} without --from, as the current chat caller. Clarify any ambiguous request before sending again.`
      : `If the owner explicitly asks to send a specific answer to it, use orchestration reply --id ${messageId} without --from, as the current chat caller.`,
    mailExcerpt && untrustedContent('Received mail excerpt', mailExcerpt),
    draftContext,
    form?.summary &&
      untrustedContent(
        'Assistant recommendation about the received mail',
        excerpt(form.summary, 1800)
      ),
    ...followUps.slice(-2)
  ]
    .filter(Boolean)
    .join('\n\n')
}
