// Plan 5.2 and 17.1 (A19): the hold step. When the assistant calls a command on the ask-first list,
// the command does not run: Orca stores the ask and returns a plain result saying it is queued for
// the owner, so the model does not look for another way. Each kind is switched on with its own rule.
import type { HeldForOwner, AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { forkCallerOf } from '../fork-bots/fork-caller'
import type { RpcContext } from '../runtime/rpc/core'
import { ASK_FIRST_COMMANDS } from './ask-first-commands'
import { assistantBotId } from './assistant-mark'
import { fromAssistant } from './assistant-not-coding'
import { alwaysAllows, taintChat } from './assistant-always-allow'
import { recordActivity } from './assistant-activity'
import { ownerCall } from './assistant-ask-run'
import { queueAsk, type QueuedAsk } from './assistant-ask-store'
import { GOOGLE_ASK_RULES } from './assistant-ask-google'
import { TOOL_ASK_RULES } from './assistant-tool-hold'
import { kindRule } from './assistant-ask-kinds'
import { SPENDING_ASK_RULES } from './assistant-ask-spending'
import { OUTSIDE_ASK_RULES } from './assistant-outside-turns'

/** What a rule may read about the call: who made it, on which host. */
export type HoldContext = Pick<RpcContext, 'caller'> &
  Partial<Pick<RpcContext, 'runtime' | 'pairedDeviceId'>>

/** How one ask-first command is held: what the owner reads, when it counts, and what to snapshot. */
export type AskFirstRule = {
  summary: (params: unknown, snapshot: unknown) => string
  /** Only some calls of the command ask (plan 5.1's "when"); absent: every call. */
  applies?: (params: unknown, context: HoldContext) => boolean | Promise<boolean>
  /** The params to store, completed while the caller is known (the account it acts as). */
  prepare?: (params: unknown, context: HoldContext) => Promise<unknown>
  /** The target's state now, rechecked when the owner approves. */
  snapshot?: (params: unknown, context: HoldContext) => Promise<unknown>
  /** At approval: why the target no longer matches its snapshot ("the draft changed."), or null. */
  recheck?: (ask: AssistantAsk) => Promise<string | null>
  /** Carries out an approved ask itself, instead of running the stored command as the owner. */
  run?: (ask: AssistantAsk) => Promise<{ ok: true; line: string } | { ok: false; message: string }>
}

const RULES = new Map<string, AskFirstRule>()

/** Switches a command on for asking (steps A23 to A29 each register their kinds). */
export function holdsForOwner(method: string, rule: AskFirstRule): void {
  RULES.set(method, rule)
}

/** Read at call time: the kind tables import modules that load the dispatcher, which loads this. */
export function askFirstRule(method: string): AskFirstRule | undefined {
  return (
    RULES.get(method) ??
    GOOGLE_ASK_RULES[method] ??
    TOOL_ASK_RULES[method] ??
    SPENDING_ASK_RULES[method] ??
    OUTSIDE_ASK_RULES[method] ??
    kindRule(method)
  )
}

// The caller's identity goes with the call, not into what is stored and later run as the owner.
const CALLER_FIELDS = new Set(['botToken', 'callerSessionId', 'forkCallerToken'])

export function storedParams(params: unknown): unknown {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    return params
  }
  return Object.fromEntries(Object.entries(params).filter(([key]) => !CALLER_FIELDS.has(key)))
}

export function heldMessage({ ask, repeat }: QueuedAsk): string {
  if (repeat === 'declined') {
    return `Not done: your owner declined this (${ask.id}) in the last day. Don't do it another way; ask them in chat if it still matters.`
  }
  if (repeat === 'waiting') {
    return `Not done yet: this is already waiting for your owner's OK as ${ask.id}. Don't retry it or do it another way.`
  }
  return `Not done yet: your owner approves this first. Orca queued it as ${ask.id} ("${ask.summary}") and will note their answer in this chat. Don't retry it or do it another way.`
}

export type AskAnnouncer = (ask: AssistantAsk) => void

/** The bots a call acts on, by name, for narrowing "always allow" to some bots. */
function botNamesOf(params: unknown, context: HoldContext): string[] {
  const id = Object.getOwnPropertyDescriptor(params ?? {}, 'botId')?.value
  const bot = context.runtime?.bots.list().find((entry) => entry.id === id)
  return bot ? [bot.name] : []
}

/** Reading what an outside chat wrote (its notes, the tasks it made) turns "always allow" off in
 *  that chat for a while (plan 5.3). */
function noteOutsideReads(
  request: { method: string; params?: unknown },
  chatSessionId: string | undefined
): void {
  const path = String(Object.getOwnPropertyDescriptor(request.params ?? {}, 'path')?.value ?? '')
  const readsNotes = request.method.startsWith('files.read') && /notes[\\/]outside/.test(path)
  if (chatSessionId && (readsNotes || request.method.startsWith('bots.items.'))) {
    taintChat(chatSessionId)
  }
}

/** Runs an always-allowed call as the owner would, says so on the activity list, and returns its result. */
async function runAllowed(
  runtime: NonNullable<HoldContext['runtime']>,
  method: string,
  params: unknown,
  summary: string
): Promise<unknown> {
  const result = await ownerCall(runtime)(method, params)
  if (!result.ok) {
    throw new Error(result.message)
  }
  recordActivity({ line: `Did it without asking (always allow): ${summary}` })
  return result.result
}

/** Holds the call when the assistant made it and its command asks first; null lets it run. */
export async function holdForOwner(
  request: {
    method: string
    params?: unknown
    orchestrationCompatibilityEvidence?: { agentSessionId?: string }
  },
  context: HoldContext,
  announce: AskAnnouncer,
  assistant: string | null = assistantBotId(),
  queue: typeof queueAsk = queueAsk,
  allowed: typeof alwaysAllows = alwaysAllows
): Promise<HeldForOwner | { ranForOwner: unknown } | null> {
  // Its token, or (plan 17, A30) a call with no token that names its chat or comes from its CLI session.
  if (!assistant || !fromAssistant(request, context, assistant)) {
    return null
  }
  const caller = forkCallerOf(context)
  const named = Object.getOwnPropertyDescriptor(request.params ?? {}, 'callerSessionId')?.value
  const chatSessionId =
    caller.kind === 'bot' ? caller.sessionId : typeof named === 'string' ? named : undefined
  noteOutsideReads(request, chatSessionId)
  const rule = askFirstRule(request.method)
  if (!rule) {
    return null
  }
  if (rule.applies && !(await rule.applies(request.params, context))) {
    return null
  }
  const params = (await rule.prepare?.(request.params, context)) ?? request.params
  const snapshot = await rule.snapshot?.(params, context)
  const kind = ASK_FIRST_COMMANDS[request.method]?.kind ?? 'ask'
  const summary = rule.summary(params, snapshot)
  const botNames = botNamesOf(params, context)
  const call = {
    method: request.method,
    kind,
    summary,
    chatSessionId: chatSessionId ?? null,
    botNames
  }
  if (context.runtime && !rule.run && allowed(call)) {
    return {
      ranForOwner: await runAllowed(context.runtime, request.method, storedParams(params), summary)
    }
  }
  const queued = queue({
    method: request.method,
    kind,
    summary,
    params: storedParams(params),
    chatSessionId: chatSessionId ?? null,
    ...(snapshot === undefined ? {} : { snapshot })
  })
  if (queued.repeat === null) {
    announce(queued.ask)
  }
  return { heldForOwner: { askId: queued.ask.id, message: heldMessage(queued) } }
}
