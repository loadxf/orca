// Plan 5.1 (A24 to A28): the kinds of A06's table that are switched on for asking, and the rule each
// of their commands asks by. A command with a rule of its own (Google's, A23) uses that one; the rest
// share a generic rule: the owner sees the command and what it was given, and approval runs it as stored.
import { clipForOwner } from '../../shared/fork-assistant/assistant-asks'
import type { AskFirstKind } from './ask-first-commands'
import { classifyCommand } from './command-classification'
import type { AskFirstRule, HoldContext } from './assistant-ask-hold'
import { botHomeFolder } from '../bots/bot-home'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { assistantBotId } from './assistant-mark'
import { namesHome } from './assistant-read-guard'

/** The kinds switched on so far, each by its own item. */
const SWITCHED_ON: ReadonlySet<AskFirstKind> = new Set<AskFirstKind>([
  'send-outside',
  'shared-work',
  'change-bot',
  'schedule',
  'bot-reach',
  'delete',
  'project'
])

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

const CALLER_FIELDS = new Set(['botToken', 'callerSessionId', 'forkCallerToken'])

/** What the command was given, short enough for one line. */
export function paramsLine(params: unknown): string {
  if (typeof params !== 'object' || params === null) {
    return ''
  }
  const shown = Object.entries(params).filter(([key]) => !CALLER_FIELDS.has(key))
  return clipForOwner(JSON.stringify(Object.fromEntries(shown)), 300)
}

// Connector verbs that only read (as a Look around run may use them) never ask.
const CONNECTOR_READS = new Set(['find', 'capabilities', 'places', 'read', 'check'])

const OWN_RULES: Readonly<Record<string, AskFirstRule>> = {
  'connector.act': {
    applies: (params) => !CONNECTOR_READS.has(String(field(params, 'verb'))),
    summary: (params) => {
      const args = field(params, 'args')
      const words = field(args, 'text') ?? field(args, 'body') ?? field(args, 'title')
      return `Slack ${String(field(params, 'verb'))} ${String(field(params, 'ref') ?? '')}${
        typeof words === 'string' ? `: "${clipForOwner(words, 200)}"` : ''
      }`
    }
  }
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined

/** The bot a call acts on: its botId, or the bot inside its `bot` or `updates.bot`. */
function targetBot(params: unknown): string | undefined {
  return (
    text(field(params, 'botId')) ??
    text(field(field(params, 'bot'), 'botId')) ??
    text(field(field(field(params, 'updates'), 'bot'), 'botId'))
  )
}

/** A06's `when` notes as code: a call that acts on the assistant itself is its own business. */
const notItself = (params: unknown) => targetBot(params) !== assistantBotId()

function sessionOf(params: unknown): string | undefined {
  return text(field(field(params, 'envelope'), 'sessionId')) ?? text(field(params, 'sessionId'))
}

/** A file inside another bot's home, by the workspace or path the call names. */
function inAnotherHome(params: unknown, context: HoldContext): boolean {
  const selector = text(field(params, 'worktree')) ?? text(field(params, 'path'))
  const assistant = assistantBotId()
  return Boolean(
    selector &&
    context.runtime?.bots.list().some(
      (bot) =>
        bot.id !== assistant &&
        namesHome(selector, {
          folderWorkspaceId: bot.folderWorkspaceId,
          folder: botHomeFolder(bot)
        })
    )
  )
}

/** A file anywhere but the assistant's own home. */
function outsideOwnHome(params: unknown, context: HoldContext): boolean {
  const selector = text(field(params, 'worktree')) ?? text(field(params, 'path'))
  const assistant = context.runtime?.bots.list().find((bot) => bot.id === assistantBotId())
  return !(
    selector &&
    assistant &&
    namesHome(selector, {
      folderWorkspaceId: assistant.folderWorkspaceId,
      folder: botHomeFolder(assistant)
    })
  )
}

/** A schedule the assistant didn't make for itself: one that runs another bot, or is another's. */
function anotherSchedule(params: unknown, context: HoldContext): boolean {
  const id = text(field(params, 'id'))
  if (!id) {
    return notItself(params)
  }
  try {
    return context.runtime?.showAutomation(id).bot?.botId !== assistantBotId()
  } catch {
    return true
  }
}

const WHEN: Readonly<Record<string, (params: unknown, context: HoldContext) => boolean>> = {
  'agentSession.respondToApproval': (params) =>
    forkBotOfSession(sessionOf(params) ?? '')?.botId !== assistantBotId(),
  'agentSession.respondToQuestion': (params) =>
    forkBotOfSession(sessionOf(params) ?? '')?.botId !== assistantBotId(),
  'files.write': inAnotherHome,
  'files.writeIfUnchanged': inAnotherHome,
  'files.createFile': inAnotherHome,
  'files.rename': inAnotherHome,
  'automation.create': (params) => notItself(params),
  'automation.update': anotherSchedule,
  'automation.delete': anotherSchedule,
  'files.delete': outsideOwnHome
}

/** The rule for a command whose kind is switched on; undefined when it doesn't ask. */
export function kindRule(method: string): AskFirstRule | undefined {
  // The table, or a namespace on the list (every command of `accounts.*` that is not a read).
  const entry = classifyCommand(method)
  if (entry.kind === 'free' || entry.kind === 'unclassified' || !SWITCHED_ON.has(entry.kind)) {
    return undefined
  }
  const own = OWN_RULES[method]
  if (own) {
    return own
  }
  const summary = (params: unknown) => `${method} ${paramsLine(params)}`
  const applies = WHEN[method] ?? (entry.when ? notItself : undefined)
  return applies === undefined ? { summary } : { summary, applies }
}
