// Plan 6.3 and 17 (A31): when an outside chat of the assistant ends a turn, Orca reads its reply form.
// Notes and tasks are written by themselves, marked as from an outside chat; the owner is told in the
// ongoing chat; a reply to the sender and a hand-off to another bot become asks; one request for more
// of the owner's own data is answered once in that chat.
import { clipForOwner, type AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { botMemoryDate } from '../../shared/bot-memory-lines'
import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { AgentJournalCursor } from '../../shared/agent-session/journal/agent-session-journal-identity'
import type { AgentSessionTurnCompletionEvent } from '../../shared/agent-session/view/agent-session-turn-completion-wire'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import { botHomeFolder } from '../bots/bot-home'
import { botChatReads } from '../bots/bot-chat-reads'
import { runtimeBotChats } from '../bots/bot-chat-session'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { writeInChat } from '../bots/bot-chat-status-line'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { heldMessage, queueAsk } from './assistant-ask-store'
import { runtimeAskAnnouncer } from './assistant-ask-announce'
import type { AskFirstRule } from './assistant-ask-hold'
import { ownerCall } from './assistant-owner-call'
import { isAssistantOutsideChat } from './assistant-chat-kind'
import { assistantBotId } from './assistant-mark'
import { recordActivity } from './assistant-activity'
import { isReviewRun, noteFinishedTurn } from './assistant-review-queue'
import { countSkillUse, skillsUsed } from './assistant-skill-curator'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { ownerCalendarToday } from './assistant-owner-calendar'
import { readOutsideTurnForm } from './assistant-outside-turn-form'
import {
  OUTSIDE_DRAFT_RECOVERY,
  OUTSIDE_DRAFT_HOST_UNAVAILABLE,
  OUTSIDE_REPLY_ALREADY_SENT,
  type OutsideMailAction,
  outsideMailDraftRefusal,
  outsideMailTarget,
  runApprovedOutsideReply
} from './assistant-draft-mail'
import {
  connectorDraftKey,
  connectorDraftProcess,
  type OutsideConnectorAction,
  outsideConnectorDraftRefusal
} from './assistant-draft-connector'

export const NEED_ANSWERED = 'assistant.outsideNeed'
export const OUTSIDE_REPLY = 'assistant.outsideReply'
export const OUTSIDE_HANDOFF = 'assistant.outsideHandoff'

let active: OrcaRuntimeService | null = null

/** The string fields of an ask's stored params. */
function strings(params: unknown): Record<string, string> {
  if (typeof params !== 'object' || params === null) {
    return {}
  }
  return Object.fromEntries(
    Object.entries(params).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  )
}

async function writeNotes(assistantId: string, sessionId: string, notes: readonly string[]) {
  const bot = active?.bots.list().find((entry) => entry.id === assistantId)
  if (!bot || notes.length === 0) {
    return
  }
  const folder = join(botHomeFolder(bot), 'memory', 'notes')
  await mkdir(folder, { recursive: true })
  const day = botMemoryDate(new Date())
  const lines = notes.map(
    (note) => `- ${day} (from outside chat ${sessionId}, someone else's words): ${note}\n`
  )
  await appendFile(join(folder, 'outside.md'), lines.join(''), 'utf8')
}

async function answerNeed(
  runtime: OrcaRuntimeService,
  assistantId: string,
  sessionId: string,
  need: string
) {
  const store = getActiveForkStore()
  if (store.read(NEED_ANSWERED, sessionId) !== undefined) {
    return
  }
  store.write(NEED_ANSWERED, sessionId, Date.now())
  const answer = /^calendar/i.test(need)
    ? await ownerCalendarToday()
    : `Orca can hand this chat your calendar only; "${need}" is not something it gathers yet.`
  await runtimeBotChats(runtime).sendToSession(
    assistantId,
    sessionId,
    `[Orca: what you asked for, once. Your owner's own data, not the sender's words.]\n${answer}`,
    undefined,
    'card-answer'
  )
}

/** What Orca does with an outside chat's form; the line for the ongoing chat. */
export async function actOnOutsideForm(
  runtime: OrcaRuntimeService,
  assistantId: string,
  sessionId: string,
  { form, mail, connector }: NonNullable<Awaited<ReturnType<typeof readOutsideTurnForm>>>,
  turn: AgentJournalCursor & { turnId: string }
): Promise<string> {
  const announce = runtimeAskAnnouncer(runtime)
  const done: string[] = []
  const home = runtime.bots.list().find((entry) => entry.id === assistantId)?.chatSessionId
  const ask = (
    method: string,
    summary: string,
    params: Record<string, unknown>,
    draftReview: NonNullable<AssistantAsk['draftReview']>,
    destinationKey?: string
  ) => {
    const queued = queueAsk({
      method,
      kind: 'send-outside',
      summary,
      params,
      draftReview,
      chatSessionId: sessionId,
      origin: { hostId: 'local', botId: assistantId, sessionId },
      ...(destinationKey ? { draftTurn: { ...turn, destinationKey } } : {})
    })
    if (queued.repeat === null) {
      announce(queued.ask)
    }
    if (queued.repeat === 'interrupted' || queued.repeat === 'declined') {
      done.push(heldMessage(queued))
    } else if (queued.ask.origin?.sessionId === sessionId) {
      done.push(`asked you: ${queued.ask.id}`)
    }
  }
  if (form.reply) {
    const db = runtime.getOrchestrationDb()
    const original = mail && db.getMessageById(mail.id)
    if (mail && original) {
      const target = outsideMailTarget(db, mail)
      const refusal = outsideMailDraftRefusal(db, original, {
        ...target,
        botId: assistantId,
        sessionId
      })
      if (refusal) {
        done.push(
          refusal === OUTSIDE_REPLY_ALREADY_SENT ? refusal : `${refusal} ${OUTSIDE_DRAFT_RECOVERY}`
        )
      } else {
        ask(
          OUTSIDE_REPLY,
          `Reply to ${clipForOwner(original.from_handle, 80)}: "${clipForOwner(form.reply, 300)}"`,
          { kind: 'mail', text: form.reply, ...target } satisfies OutsideMailAction,
          { action: 'reply', destination: original.from_handle },
          mail.id
        )
      }
    } else if (connector) {
      const refusal = outsideConnectorDraftRefusal(runtime, {
        ...connector,
        sessionId,
        botId: assistantId
      })
      if (refusal) {
        done.push(refusal)
      } else {
        const target = runtime.getExternalConversationSeam()?.replyTarget(chatPaneKey(sessionId))
        ask(
          OUTSIDE_REPLY,
          `Reply in ${clipForOwner(target?.place ?? 'the linked Slack thread', 80)}: "${clipForOwner(form.reply, 300)}"`,
          {
            kind: 'connector',
            text: form.reply,
            conversation: connector.conversation,
            deliveryId: connector.deliveryId,
            processId: connectorDraftProcess
          } satisfies OutsideConnectorAction,
          { action: 'reply', destination: target?.place ?? connector.conversation.externalId },
          connectorDraftKey(connector)
        )
      }
    } else {
      done.push(OUTSIDE_DRAFT_RECOVERY)
    }
  }
  if (form.handoff) {
    ask(
      OUTSIDE_HANDOFF,
      `Hand to ${form.handoff.bot}: "${clipForOwner(form.handoff.text, 300)}"`,
      { ...form.handoff, ...(home ? { from: `orca_session_id:${home}` } : {}) },
      { action: 'handoff', destination: form.handoff.bot }
    )
  }
  await writeNotes(assistantId, sessionId, form.notes)
  if (form.notes.length > 0) {
    done.push(`noted ${form.notes.length}`)
  }
  for (const task of form.tasks) {
    await ownerCall(runtime)('bots.items.add', {
      title: task.slice(0, 200),
      description: `From an outside chat (${sessionId}): someone else asked.`,
      ...(home ? { callerSessionId: home } : {})
    })
  }
  if (form.tasks.length > 0) {
    done.push(`added ${form.tasks.length} task(s)`)
  }
  if (form.need) {
    await answerNeed(runtime, assistantId, sessionId, form.need)
  }
  const said = form.summary.slice(0, 400) || '(no summary)'
  return `Outside chat ${sessionId}: ${said}${done.length > 0 ? ` [Orca: ${done.join('; ')}]` : ''}`
}

async function onCompletion(runtime: OrcaRuntimeService, event: AgentSessionTurnCompletionEvent) {
  if (event.type !== 'completion') {
    return
  }
  // Orca's own Look around and Tidy-up runs are neither reviewed nor outside chats.
  const background = (id: string) =>
    runtime.lookAround.botOfLook(id) !== null || runtime.lookAround.botOfTidyUp(id) !== null
  if (background(event.completion.sessionId)) {
    return
  }
  // Every bot chat's finished turn is queued for the review (A41), however it ended.
  noteFinishedTurn(event.completion.sessionId, event.completion.completedAt)
  if (
    event.completion.outcome !== 'success' ||
    ('assistantOwnerInput' in event.completion && event.completion.assistantOwnerInput === true)
  ) {
    return
  }
  const { sessionId, completedAt, journalCursor, turnId, scope } = event.completion
  const assistantId = assistantBotId()
  const isHome = (id: string) => runtime.bots.list().some((bot) => bot.chatSessionId === id)
  if (!assistantId || isReviewRun(sessionId)) {
    return
  }
  if (!isAssistantOutsideChat(sessionId, undefined, isHome)) {
    // A chat of the assistant's own: which of its skills the turn used (A51).
    if (forkBotOfSession(sessionId)?.botId === assistantId) {
      const used = await botChatReads(runtime).messagesSince(sessionId, completedAt - 30 * 60_000)
      countSkillUse(skillsUsed(used))
    }
    return
  }
  if (!journalCursor || scope.executionHostId !== 'local') {
    return
  }
  const reads = await getStructuredAgentSessionHost()?.journalReads(sessionId)
  if (!reads) {
    return
  }
  const proposal = await readOutsideTurnForm(reads, turnId, journalCursor)
  if (!proposal) {
    return
  }
  const line = await actOnOutsideForm(runtime, assistantId, sessionId, proposal, {
    ...journalCursor,
    turnId
  })
  writeInChat(sessionId, { kind: 'status', text: line }, 'assistant-outside')
  recordActivity({ line })
}

/** The runtime the watcher acts through, set at desktop start; nothing is subscribed yet. */
export function setOutsideTurnsRuntime(runtime: OrcaRuntimeService): void {
  active = runtime
}

let watching = false

/** Starts watching every turn on the host, once, when a bot's chat first launches (the host is
 *  installed by then; installing it at startup would hold the app's start). */
export function watchAssistantOutsideTurns(): void {
  const runtime = active
  const host = getStructuredAgentSessionHost()
  if (watching || !runtime || !host) {
    return
  }
  watching = true
  host.subscribeTurnCompletions({
    id: 'assistant-outside-turns',
    emit: (event) => {
      void onCompletion(runtime, event).catch((error: unknown) =>
        console.warn('[assistant] could not act on an outside chat’s reply', error)
      )
    }
  })
}

/** Approving a reply or hand-off sends it as the owner would, through Orca's own commands. */
export const OUTSIDE_ASK_RULES: Readonly<Record<string, AskFirstRule>> = {
  [OUTSIDE_REPLY]: {
    summary: () => '',
    run: async (ask) =>
      active ? runApprovedOutsideReply(active, ask) : OUTSIDE_DRAFT_HOST_UNAVAILABLE
  },
  [OUTSIDE_HANDOFF]: {
    summary: () => '',
    run: async (ask) => {
      if (!active) {
        return OUTSIDE_DRAFT_HOST_UNAVAILABLE
      }
      const params = strings(ask.params)
      const result = await ownerCall(active)('orchestration.send', {
        to: `bot:${params.bot}`,
        type: 'handoff',
        subject: 'From the assistant',
        body: params.text,
        ...(params.from ? { from: params.from } : {})
      })
      return result.ok
        ? { ok: true, line: `Your owner approved ${ask.id}; it was handed to ${params.bot}.` }
        : result
    }
  }
}
