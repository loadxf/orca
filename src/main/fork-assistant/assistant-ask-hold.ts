// Plan 5.2 and 17.1 (A19): the hold step. When the assistant calls a command on the ask-first list,
// the command does not run: Orca stores the ask and returns a plain result saying it is queued for
// the owner, so the model does not look for another way. Each kind is switched on with its own rule.
import type { HeldForOwner, AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { forkCallerOf } from '../fork-bots/fork-caller'
import type { RpcContext } from '../runtime/rpc/core'
import { ASK_FIRST_COMMANDS } from './ask-first-commands'
import { assistantBotId } from './assistant-mark'
import { queueAsk, type QueuedAsk } from './assistant-ask-store'

/** How one ask-first command is held: what the owner reads, when it counts, and what to snapshot. */
export type AskFirstRule = {
  summary: (params: unknown) => string
  /** Only some calls of the command ask (plan 5.1's "when"); absent: every call. */
  applies?: (params: unknown, assistant: string) => boolean
  /** The target's state now, rechecked when the owner approves. */
  snapshot?: (params: unknown) => Promise<unknown>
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

export function askFirstRule(method: string): AskFirstRule | undefined {
  return RULES.get(method)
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

/** Holds the call when the assistant made it and its command asks first; null lets it run. */
export async function holdForOwner(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'>,
  announce: AskAnnouncer,
  assistant: string | null = assistantBotId(),
  queue: typeof queueAsk = queueAsk
): Promise<HeldForOwner | null> {
  const rule = RULES.get(request.method)
  if (!assistant || !rule) {
    return null
  }
  const caller = forkCallerOf(context)
  if (caller.kind !== 'bot' || caller.botId !== assistant) {
    return null
  }
  if (rule.applies && !rule.applies(request.params, assistant)) {
    return null
  }
  const snapshot = await rule.snapshot?.(request.params)
  const queued = queue({
    method: request.method,
    kind: ASK_FIRST_COMMANDS[request.method]?.kind ?? 'ask',
    summary: rule.summary(request.params),
    params: storedParams(request.params),
    chatSessionId: caller.sessionId ?? null,
    ...(snapshot === undefined ? {} : { snapshot })
  })
  if (queued.repeat === null) {
    announce(queued.ask)
  }
  return { heldForOwner: { askId: queued.ask.id, message: heldMessage(queued) } }
}
