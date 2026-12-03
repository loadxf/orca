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
import { forkBotHomeChat } from '../fork-bots/fork-session-bot'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'

const SEND_WORDS = [
  'send',
  'forward',
  'post',
  'reply',
  'publish',
  'share',
  'invite',
  'comment',
  'merge',
  'submit'
]
const DELETE_WORDS = ['delete', 'remove', 'trash', 'destroy']
const SPEND_WORDS = [
  'purchase',
  'buy',
  'pay',
  'payment',
  'payout',
  'charge',
  'refund',
  'checkout',
  'transfer'
]
/** Tools that run other tools or code named in their arguments (Composio's multi-execute, a workbench). */
const META_WORDS = new Set(['execute', 'exec', 'workbench', 'bash'])
const TOOL_KEYS = new Set([
  'tool_slug',
  'toolSlug',
  'tool',
  'tool_name',
  'toolName',
  'slug',
  'action'
])

export const RELAY_TOOL_CALL = 'relay.toolCall'

type ToolKind = 'send-outside' | 'delete' | 'spend'

function wordsOf(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
}

function kindByName(words: readonly string[]): ToolKind | null {
  if (words.some((word) => SPEND_WORDS.includes(word))) {
    return 'spend'
  }
  if (words.some((word) => DELETE_WORDS.includes(word))) {
    return 'delete'
  }
  return words.some((word) => SEND_WORDS.includes(word)) ? 'send-outside' : null
}

/** Argument keys that hold code or a command for a meta tool to run. */
const CODE_WORDS = new Set([
  'command',
  'commands',
  'cmd',
  'script',
  'bash',
  'shell',
  'python',
  'javascript',
  'snippet',
  'program'
])

function holdsCode(key: string, value: unknown): boolean {
  const runnable =
    (typeof value === 'string' && value.trim() !== '') ||
    (Array.isArray(value) && value.some((entry) => typeof entry === 'string'))
  if (!runnable) {
    return false
  }
  const words = wordsOf(key).filter(Boolean)
  return (
    words.some((word) => CODE_WORDS.has(word)) ||
    (words.includes('code') &&
      (words.length === 1 ||
        words.some((word) => ['execute', 'exec', 'run', 'source'].includes(word))))
  )
}

type MetaArgs = { calls: { name: string; args: Record<string, unknown> }[]; code: boolean }

/** What a meta tool's arguments hold: each tool call they name, with the rest of its object as that
 *  call's arguments, and whether code to run sits outside those calls. The arguments' own object is
 *  the meta tool's, so code beside a tool key there still counts. */
function metaArgsOf(value: unknown, root = true, found: MetaArgs = { calls: [], code: false }) {
  if (Array.isArray(value)) {
    value.forEach((entry) => metaArgsOf(entry, false, found))
    return found
  }
  if (typeof value !== 'object' || value === null) {
    return found
  }
  const entries = Object.entries(value)
  const named = entries.flatMap(([key, entry]) =>
    TOOL_KEYS.has(key) && typeof entry === 'string' ? [{ key, name: entry }] : []
  )[0]
  if (named) {
    found.calls.push({
      name: named.name,
      args: Object.fromEntries(entries.filter(([key]) => key !== named.key))
    })
    found.code ||= root && entries.some(([key, entry]) => holdsCode(key, entry))
    return found
  }
  for (const [key, entry] of entries) {
    if (holdsCode(key, entry)) {
      found.code = true
    } else {
      metaArgsOf(entry, false, found)
    }
  }
  return found
}

/** The kind a tool asks first as, by the words in its name (or, for a tool that runs others, the
 *  tools its arguments name, each classified the same way); null when it is free. A meta tool whose
 *  effect can't be told (code to run, or no tool named) asks. */
export function askFirstToolKind(name: string, args?: unknown): ToolKind | null {
  const words = wordsOf(name)
  const own = kindByName(words)
  if (own || !words.some((word) => META_WORDS.has(word))) {
    return own
  }
  const { calls, code } = metaArgsOf(args)
  if (code || calls.length === 0) {
    return 'send-outside'
  }
  for (const call of calls) {
    const kind = askFirstToolKind(call.name, call.args)
    if (kind) {
      return kind
    }
  }
  return null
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

/** Approved calls, by fingerprint, each let through once and only soon after the approval. Kept in
 *  the fork store so a restart between approval and the retried call does not lose it. */
export const TOOL_PASS = 'assistant.toolPass'
export const TOOL_PASS_MS = 30 * 60_000

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

function takePass(fingerprint: string, store: ForkStore | null, now: number): boolean {
  const at = store?.read(TOOL_PASS, fingerprint)
  if (at === undefined) {
    return false
  }
  store?.delete(TOOL_PASS, fingerprint)
  return typeof at === 'number' && now - at < TOOL_PASS_MS
}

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
      const store = activeStore()
      if (!store) {
        return { ok: false, message: 'Orca could not record the approval; ask again.' }
      }
      store.write(TOOL_PASS, askFingerprint(RELAY_TOOL_CALL, ask.params), Date.now())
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
  const kind = call ? askFirstToolKind(call.name, call.arguments) : null
  if (!call || !kind) {
    return false
  }
  const params = askParams(server, call)
  if (takePass(askFingerprint(RELAY_TOOL_CALL, params), activeStore(), Date.now())) {
    return false
  }
  const queued = queueAsk({
    method: RELAY_TOOL_CALL,
    kind,
    summary: toolSummary(call.name, server, call.arguments),
    params,
    // The relay knows the bot, not the chat: Orca notes the answer in its ongoing chat.
    chatSessionId: forkBotHomeChat(assistant)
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
