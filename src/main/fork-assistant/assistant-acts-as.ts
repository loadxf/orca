// Plan 5.4 and 17 (A21): the assistant's token goes with every call (the CLI puts it in the request
// envelope), and a call must not name another bot to act as. Some commands take who acts from their
// params (Google's bot token, the chat a Slack reply comes from, `callerSessionId`); for a call made
// with the assistant's token, each of those must be the assistant's too.
import { botToolRelay } from '../bots/tool-relay/bot-tool-relay'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import type { RpcContext } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'

export const ACTS_AS_ANOTHER =
  'assistant_acts_as_another: this call names another bot or chat to act as. Use your own chat; nothing was done.'

function field(params: unknown, key: string): unknown {
  return typeof params === 'object' && params !== null
    ? Object.getOwnPropertyDescriptor(params, key)?.value
    : undefined
}

/** The params that say who acts, and the bot each names. */
const ACTING_FIELDS: readonly {
  key: string
  botOf: (value: string) => string | null | undefined
  /** Only these commands read the field as who acts. */
  methods?: ReadonlySet<string>
}[] = [
  { key: 'botToken', botOf: (token) => botToolRelay.botOf(token) },
  { key: 'callerSessionId', botOf: (id) => forkBotOfSession(id)?.botId },
  {
    key: 'sessionId',
    botOf: (id) => forkBotOfSession(id)?.botId,
    methods: new Set(['connector.act', 'connector.reply', 'connector.react'])
  }
]

export function assertAssistantActsAsItself(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'>,
  assistant: string | null = assistantBotId(),
  fields = ACTING_FIELDS
): void {
  const caller = forkCallerOf(context)
  if (!assistant || caller.kind !== 'bot' || caller.botId !== assistant) {
    return
  }
  for (const { key, botOf, methods } of fields) {
    const value = field(request.params, key)
    if (typeof value !== 'string' || (methods && !methods.has(request.method))) {
      continue
    }
    if (botOf(value) !== assistant) {
      throw new Error(ACTS_AS_ANOTHER)
    }
  }
}
