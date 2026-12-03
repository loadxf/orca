// Plan 4.4, 5.4 and 17 (A22): the assistant's tool calls through Orca's relay are sorted like its
// commands. A call whose tool sends, posts, shares, merges or deletes (by the verbs in its name) is
// held as an ask; the agent gets a normal tool result saying so. The owner's approval lets that one
// exact call through once, and Orca tells the assistant to make it again. Outside servers' tool names
// can't be listed ahead, so the rule, not a list of names, is what is classified.
import type { ServerResponse } from 'node:http'
import { clipForOwner } from '../../shared/fork-assistant/assistant-asks'
import { askFingerprint, heldMessage, queueAsk } from './assistant-ask-store'
import { assistantBotId } from './assistant-mark'
import type { AskAnnouncer, AskFirstRule } from './assistant-ask-hold'
import { notifyForkBotsChanged } from '../fork-bots/fork-bots-changed'

const ASK_FIRST_VERBS = new Set([
  'send',
  'post',
  'reply',
  'publish',
  'share',
  'invite',
  'comment',
  'merge',
  'delete',
  'remove',
  'trash',
  'destroy',
  'purchase',
  'pay',
  'checkout',
  'transfer'
])

export const RELAY_TOOL_CALL = 'relay.toolCall'

/** The kind a tool asks first as, by the words in its name; null when it is free. */
export function askFirstToolKind(name: string): 'send-outside' | 'delete' | 'spend' | null {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
  const verb = words.find((word) => ASK_FIRST_VERBS.has(word))
  if (!verb) {
    return null
  }
  if (['delete', 'remove', 'trash', 'destroy'].includes(verb)) {
    return 'delete'
  }
  return ['purchase', 'pay', 'checkout', 'transfer'].includes(verb) ? 'spend' : 'send-outside'
}

type ToolCall = { id: string | number; name: string; arguments: unknown }

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

function toolCallOf(body: Buffer | undefined): ToolCall | null {
  let message: unknown
  try {
    message = JSON.parse(body?.toString('utf8') ?? '')
  } catch {
    return null
  }
  const id = field(message, 'id')
  if (
    field(message, 'method') !== 'tools/call' ||
    (typeof id !== 'string' && typeof id !== 'number')
  ) {
    return null
  }
  const params = field(message, 'params')
  const name = field(params, 'name')
  return typeof name === 'string' ? { id, name, arguments: field(params, 'arguments') ?? {} } : null
}

const toolSummary = (tool: string, server: string, args: unknown) =>
  `Use the tool ${tool} (${server}) with ${clipForOwner(JSON.stringify(args), 300)}`

/** Approved calls, by fingerprint, each let through once. */
const passes = new Set<string>()

const askParams = (server: string, call: ToolCall) => ({
  server,
  tool: call.name,
  arguments: call.arguments
})

export const TOOL_ASK_RULES: Readonly<Record<string, AskFirstRule>> = {
  [RELAY_TOOL_CALL]: {
    summary: (params) =>
      toolSummary(
        String(field(params, 'tool')),
        String(field(params, 'server')),
        field(params, 'arguments')
      ),
    run: async (ask) => {
      passes.add(askFingerprint(RELAY_TOOL_CALL, ask.params))
      return {
        ok: true,
        line: `Your owner approved ${ask.id}: ${ask.summary}. Make that exact tool call again now; Orca lets it through once.`
      }
    }
  }
}

/**
 * Answers a held tool call of the assistant's with a tool result saying it is queued; false lets the
 * request go on to its server.
 */
export function answerHeldToolCall(
  owner: string,
  body: Buffer | undefined,
  res: ServerResponse,
  server: string,
  announce: AskAnnouncer = () => notifyForkBotsChanged(),
  assistant: string | null = assistantBotId()
): boolean {
  if (!assistant || owner !== assistant) {
    return false
  }
  const call = toolCallOf(body)
  const kind = call ? askFirstToolKind(call.name) : null
  if (!call || !kind) {
    return false
  }
  const params = askParams(server, call)
  if (passes.delete(askFingerprint(RELAY_TOOL_CALL, params))) {
    return false
  }
  const queued = queueAsk({
    method: RELAY_TOOL_CALL,
    kind,
    summary: toolSummary(call.name, server, call.arguments),
    params,
    chatSessionId: null
  })
  if (queued.repeat === null) {
    announce(queued.ask)
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(
    JSON.stringify({
      jsonrpc: '2.0',
      id: call.id,
      result: { content: [{ type: 'text', text: heldMessage(queued) }] }
    })
  )
  return true
}
