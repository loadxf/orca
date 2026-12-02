// Plan 5.1 (A24 to A28): the kinds of A06's table that are switched on for asking, and the rule each
// of their commands asks by. A command with a rule of its own (Google's, A23) uses that one; the rest
// share a generic rule: the owner sees the command and what it was given, and approval runs it as stored.
import type { AskFirstKind } from './ask-first-commands'
import { ASK_FIRST_COMMANDS } from './ask-first-commands'
import type { AskFirstRule } from './assistant-ask-hold'

/** The kinds switched on so far, each by its own item. */
const SWITCHED_ON: ReadonlySet<AskFirstKind> = new Set<AskFirstKind>([
  'send-outside',
  'shared-work'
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
  return JSON.stringify(Object.fromEntries(shown)).slice(0, 300)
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
        typeof words === 'string' ? `: "${words.slice(0, 200)}"` : ''
      }`
    }
  }
}

/** The rule for a command whose kind is switched on; undefined when it doesn't ask. */
export function kindRule(method: string): AskFirstRule | undefined {
  const entry = ASK_FIRST_COMMANDS[method]
  if (!entry || !SWITCHED_ON.has(entry.kind)) {
    return undefined
  }
  const own = OWN_RULES[method]
  if (own) {
    return own
  }
  return { summary: (params) => `${method} ${paramsLine(params)}` }
}
