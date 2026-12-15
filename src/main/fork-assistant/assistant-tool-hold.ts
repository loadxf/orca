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

const wordSet = (words: string) => new Set(words.split(' '))
const SEND_WORDS = wordSet('send forward post reply publish share invite comment merge submit')
const DELETE_WORDS = wordSet('delete remove trash destroy')
const SPEND_WORDS = wordSet('purchase buy pay payment payout charge refund checkout transfer')
/** Tools that run other tools or code named in their arguments (Composio's multi-execute, a workbench). */
const META_WORDS = wordSet('execute exec workbench bash')
const TOOL_KEYS = wordSet('tool_slug toolSlug tool tool_name toolName slug action')

export const RELAY_TOOL_CALL = 'relay.toolCall'

type ToolKind = 'send-outside' | 'delete' | 'spend'

function wordsOf(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
}

function kindByName(words: readonly string[]): ToolKind | null {
  if (words.some((word) => SPEND_WORDS.has(word))) {
    return 'spend'
  }
  if (words.some((word) => DELETE_WORDS.has(word))) {
    return 'delete'
  }
  return words.some((word) => SEND_WORDS.has(word)) ? 'send-outside' : null
}

/** Argument keys that hold code or a command for a meta tool to run. */
const CODE_WORDS = wordSet(
  'command commands cmd script bash shell python javascript snippet program'
)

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

type MetaArgs = { calls: string[]; opaque: boolean }

/** What a meta tool's arguments hold: every tool call named at any depth, and whether code to run
 *  or an opaque nested meta tool sits anywhere in the arguments. */
function metaArgsOf(value: unknown, found: MetaArgs = { calls: [], opaque: false }): MetaArgs {
  if (Array.isArray(value)) {
    value.forEach((entry) => metaArgsOf(entry, found))
    return found
  }
  if (typeof value !== 'object' || value === null) {
    return found
  }
  const names: string[] = []
  const before = found.calls.length
  for (const [key, entry] of Object.entries(value)) {
    if (TOOL_KEYS.has(key) && typeof entry === 'string') {
      if (entry.trim() !== '') {
        names.push(entry)
      }
    } else if (holdsCode(key, entry)) {
      found.opaque = true
    } else {
      metaArgsOf(entry, found)
    }
  }
  const hasNestedCalls = found.calls.length > before
  for (const name of names) {
    found.calls.push(name)
    if (!hasNestedCalls && wordsOf(name).some((word) => META_WORDS.has(word))) {
      found.opaque = true
    }
  }
  return found
}

/** The kind a tool asks first as, by the words in its name (or, for a tool that runs others, every
 *  tool its arguments name, each classified the same way); null when it is free. A meta tool whose
 *  effect can't be told (code to run, or no tool named) asks. */
export function askFirstToolKind(name: string, args?: unknown): ToolKind | null {
  const words = wordsOf(name)
  const own = kindByName(words)
  if (own || !words.some((word) => META_WORDS.has(word))) {
    return own
  }
  const { calls, opaque } = metaArgsOf(args)
  let found: ToolKind | null = null
  for (const call of calls) {
    const kind = kindByName(wordsOf(call))
    if (kind === 'spend') {
      return kind
    }
    if (kind === 'delete' || (kind && !found)) {
      found = kind
    }
  }
  return found ?? (opaque || calls.length === 0 ? 'send-outside' : null)
}

type ToolCall = { id: string | number | null; name: string; arguments: unknown }

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

function parseJsonBody(body: Buffer | undefined): unknown {
  try {
    return JSON.parse(body?.toString('utf8') ?? '')
  } catch {
    return null
  }
}

function parseToolCall(message: unknown): ToolCall | null {
  if (field(message, 'method') !== 'tools/call') {
    return null
  }
  const rawId = field(message, 'id')
  const id = typeof rawId === 'string' || typeof rawId === 'number' ? rawId : null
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

function hasFreshPass(fingerprint: string, store: ForkStore | null, now: number): boolean {
  const at = store?.read(TOOL_PASS, fingerprint)
  if (at === undefined) {
    return false
  }
  if (typeof at === 'number' && now - at < TOOL_PASS_MS) {
    return true
  }
  store?.delete(TOOL_PASS, fingerprint)
  return false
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

const BATCH_HELD_TEXT =
  'This batch was held because another tool call in it needs your owner’s approval; retry this call on its own.'

/**
 * Answers a held tool call (or JSON-RPC batch carrying one) of the assistant's with a tool result
 * saying it is queued; false lets the request go on to its server.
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
  const message = parseJsonBody(body)
  const batch = Array.isArray(message)
  const parsed = (batch ? message : [message]).map((entry) => {
    const call = parseToolCall(entry)
    const kind = call ? askFirstToolKind(call.name, call.arguments) : null
    return { entry, call, kind }
  })
  const held = parsed.filter(
    (item): item is { entry: unknown; call: ToolCall; kind: ToolKind } =>
      item.call !== null && item.kind !== null
  )
  if (held.length === 0) {
    return false
  }
  const store = activeStore()
  const now = Date.now()
  const fingerprints = held.map((item) =>
    askFingerprint(RELAY_TOOL_CALL, askParams(server, item.call))
  )
  if (
    new Set(fingerprints).size === fingerprints.length &&
    fingerprints.every((fp) => hasFreshPass(fp, store, now))
  ) {
    fingerprints.forEach((fp) => store?.delete(TOOL_PASS, fp))
    return false
  }
  const chatSessionId = forkBotHomeChat(assistant)
  const queueReply = (call: ToolCall, kind: ToolKind) => {
    const queued = queueAsk({
      method: RELAY_TOOL_CALL,
      kind,
      summary: toolSummary(call.name, server, call.arguments),
      params: askParams(server, call),
      origin: { hostId: 'local', botId: assistant, sessionId: null },
      // The relay knows the bot, not the chat: Orca notes the answer in its ongoing chat.
      chatSessionId
    })
    if (queued.repeat === null) {
      announce(queued.ask)
    }
    return {
      jsonrpc: '2.0',
      id: call.id,
      result: { content: [{ type: 'text', text: heldMessage(queued) }] }
    }
  }
  const payload = batch
    ? parsed.flatMap<Record<string, unknown>>(({ entry, call, kind }) => {
        if (call && kind) {
          return [queueReply(call, kind)]
        }
        const rawId = field(entry, 'id')
        if (typeof rawId !== 'string' && typeof rawId !== 'number') {
          return []
        }
        return [
          call
            ? {
                jsonrpc: '2.0',
                id: rawId,
                result: { isError: true, content: [{ type: 'text', text: BATCH_HELD_TEXT }] }
              }
            : { jsonrpc: '2.0', id: rawId, error: { code: -32000, message: BATCH_HELD_TEXT } }
        ]
      })
    : queueReply(held[0]!.call, held[0]!.kind)
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
  return true
}
