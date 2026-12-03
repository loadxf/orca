// Plan 6.3 and 17 (A31): when an outside chat of the assistant ends a turn, Orca reads its reply form.
// Notes and tasks are written by themselves, marked as from an outside chat; the owner is told in the
// ongoing chat; a reply to the sender and a hand-off to another bot become asks; one request for more
// of the owner's own data is answered once in that chat.
import { clipForOwner } from '../../shared/fork-assistant/assistant-asks'
import { botMemoryDate } from '../../shared/bot-memory-lines'
import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { orchestrationMailNotice } from '../../shared/agent-session/journal/agent-session-message-source'
import type { AgentSessionTurnCompletionEvent } from '../../shared/agent-session/view/agent-session-turn-completion-wire'
import { nativeChatProseToMarkdown } from '../../shared/native-chat/transcript/row-content/native-chat-prose'
import { botHomeFolder } from '../bots/bot-home'
import { botChatReads } from '../bots/bot-chat-reads'
import { runtimeBotChats } from '../bots/bot-chat-session'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { writeInChat } from '../bots/bot-chat-status-line'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { queueAsk } from './assistant-ask-store'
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
import { readOutsideForm, type OutsideForm } from './assistant-outside-form'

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

function text(items: readonly AgentJournalRenderItem[], role: 'user' | 'assistant'): string[] {
  return items.flatMap((item) =>
    item.body.kind === 'message' && item.body.role === role
      ? [nativeChatProseToMarkdown(item.body.blocks).trim()]
      : []
  )
}

/** Mail Orca itself delivered into the chat, from its host-written record, never the sender's text. */
export type DeliveredMail = { id: string; mailbox: string }

function lastDeliveredMail(items: readonly AgentJournalRenderItem[]): DeliveredMail | null {
  for (const item of items.toReversed()) {
    const notice =
      item.body.kind === 'message' && item.body.role === 'user'
        ? orchestrationMailNotice(item.body.from)
        : null
    const message = notice?.messages.at(-1)
    if (notice && message) {
      return { id: message.messageId, mailbox: notice.mailbox }
    }
  }
  return null
}

/** How an answer to whoever wrote goes back: the thread the chat is linked to, or the mail it got. */
function replyRoute(sessionId: string, mail: DeliveredMail | null): Record<string, string> {
  return mail ? { kind: 'mail', id: mail.id, from: mail.mailbox } : { kind: 'thread', sessionId }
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
  form: OutsideForm,
  mail: DeliveredMail | null
): Promise<string> {
  const announce = runtimeAskAnnouncer(runtime)
  const done: string[] = []
  await writeNotes(assistantId, sessionId, form.notes)
  if (form.notes.length > 0) {
    done.push(`noted ${form.notes.length}`)
  }
  const home = runtime.bots.list().find((entry) => entry.id === assistantId)?.chatSessionId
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
  const ask = (method: string, summary: string, params: Record<string, unknown>) => {
    const queued = queueAsk({
      method,
      kind: 'send-outside',
      summary,
      params,
      chatSessionId: home ?? null
    })
    if (queued.repeat === null) {
      announce(queued.ask)
    }
    done.push(`asked you: ${queued.ask.id}`)
  }
  if (form.reply) {
    ask(OUTSIDE_REPLY, `Send this reply from an outside chat: "${clipForOwner(form.reply, 300)}"`, {
      text: form.reply,
      ...replyRoute(sessionId, mail)
    })
  }
  if (form.handoff) {
    ask(OUTSIDE_HANDOFF, `Hand to ${form.handoff.bot}: "${clipForOwner(form.handoff.text, 300)}"`, {
      ...form.handoff,
      ...(home ? { from: `orca_session_id:${home}` } : {})
    })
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
  if (event.completion.outcome !== 'success') {
    return
  }
  const { sessionId, completedAt } = event.completion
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
  const items = await botChatReads(runtime).messagesSince(sessionId, completedAt - 30 * 60_000)
  const last = text(items, 'assistant').at(-1)
  if (!last) {
    return
  }
  const line = await actOnOutsideForm(
    runtime,
    assistantId,
    sessionId,
    readOutsideForm(last),
    lastDeliveredMail(items)
  )
  const home = runtime.bots.list().find((bot) => bot.id === assistantId)?.chatSessionId
  writeInChat(home ?? undefined, { kind: 'status', text: line }, 'assistant-outside')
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
    run: async (ask) => {
      if (!active) {
        return { ok: false, message: 'Orca is not ready to send yet.' }
      }
      const params = strings(ask.params)
      const result =
        params.kind === 'mail'
          ? await ownerCall(active, params.from?.replace(/^orca_session_id:/, ''))(
              'orchestration.reply',
              { id: params.id, body: params.text }
            )
          : await ownerCall(active)('connector.act', {
              sessionId: params.sessionId,
              verb: 'reply',
              ref: null,
              args: { text: params.text }
            })
      return result.ok
        ? { ok: true, line: `Your owner approved ${ask.id}; the reply was sent.` }
        : result
    }
  },
  [OUTSIDE_HANDOFF]: {
    summary: () => '',
    run: async (ask) => {
      if (!active) {
        return { ok: false, message: 'Orca is not ready to send yet.' }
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
