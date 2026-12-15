// Plan 5.2 and 17.1 (A19): the hold step. When the assistant calls a command on the ask-first list,
// the command does not run: Orca stores the ask and returns a plain result saying it is queued for
// the owner, so the model does not look for another way. Each kind is switched on with its own rule.
import type { HeldForOwner, AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { forkCallerOf } from '../fork-bots/fork-caller'
import type { RpcContext } from '../runtime/rpc/core'
import { ASK_FIRST_COMMANDS, type AskFirstKind } from './ask-first-commands'
import { assistantBotId } from './assistant-mark'
import { fromAssistant } from './assistant-not-coding'
import { assistantOwnerNeedsApproval, assistantOwnerUsesSharedRoute } from './assistant-owner-turn'
import { requiresExplicitBotApproval } from './assistant-explicit-approval'
import { alwaysAllows } from './assistant-always-allow'
import { recordActivity } from './assistant-activity'
import { ownerCall, type AskCall } from './assistant-owner-call'
import { heldMessage, queueAsk } from './assistant-ask-store'
import { GOOGLE_ASK_RULES } from './assistant-ask-google'
import { TOOL_ASK_RULES } from './assistant-tool-hold'
import { callerChatBot, kindRule, sessionBot } from './assistant-ask-kinds'
import { ZodObject } from 'zod'
import { RPC_PARAMS_BY_METHOD } from '../../shared/rpc-contract/rpc-params-catalog.generated'
import { SPENDING_ASK_RULES } from './assistant-ask-spending'
import { OUTSIDE_ASK_RULES } from './assistant-outside-turns'
import { willyAuthority } from './willy-owner-authority'
import { SOUL_PROPOSAL_METHOD } from './assistant-soul-approval'
import { LOCAL_ACCOUNT_ENROLL_STATUS } from '../../shared/rpc-contract/accounts/local-account-enrollment-params'

/** What a rule may read about the call: who made it, on which host. */
export type HoldContext = Pick<RpcContext, 'caller'> &
  Partial<Pick<RpcContext, 'runtime' | 'pairedDeviceId'>>

/** How one ask-first command is held: what the owner reads, when it counts, and what to snapshot. */
export type AskFirstRule = {
  summary: (params: unknown, snapshot: unknown) => string
  /** The kind this call asks as, when it differs from its command's; absent: the command's. */
  kind?: (params: unknown, context: HoldContext) => AskFirstKind | undefined
  /** Only some calls of the command ask (plan 5.1's "when"); absent: every call. */
  applies?: (params: unknown, context: HoldContext) => boolean | Promise<boolean>
  /** The params to store, completed while the caller is known (the account it acts as). */
  prepare?: (params: unknown, context: HoldContext) => Promise<unknown>
  /** The target's state now, rechecked when the owner approves. */
  snapshot?: (params: unknown, context: HoldContext) => Promise<unknown>
  /** At approval: why the target no longer matches its snapshot ("the draft changed."), or null.
   *  `call` runs a read as the owner, as the approval will run the command. */
  recheck?: (ask: AssistantAsk, call: AskCall) => Promise<string | null>
  /** Who the call reaches, for narrowing "always allow" by person; absent: it names no recipients. */
  recipients?: (params: unknown, snapshot: unknown) => string[]
  /** Carries out an approved ask itself, instead of running the stored command as the owner. */
  run?: (
    ask: AssistantAsk
  ) => Promise<
    | { ok: true; line: string }
    | { ok: false; message: string; preEffect?: 'retry' | 'refused'; uncertain?: true }
  >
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

/** Whether the command's params take a `botId`; a stored copy given one it doesn't take would name
 *  the wrong bot to "always allow". */
function takesBotId(method: string): boolean {
  const schema: unknown = Object.getOwnPropertyDescriptor(RPC_PARAMS_BY_METHOD, method)?.value
  return schema instanceof ZodObject && 'botId' in schema.shape
}

/** A `bots.*` command naming no bot (or an empty one) acts on the calling chat's; the stored copy
 *  loses that chat, so it names the bot instead. */
function namingCallerBot(method: string, params: unknown): unknown {
  const named = Object.getOwnPropertyDescriptor(params ?? {}, 'botId')?.value
  if (
    !method.startsWith('bots.') ||
    typeof params !== 'object' ||
    params === null ||
    (typeof named === 'string' && named !== '') ||
    !takesBotId(method)
  ) {
    return params
  }
  const botId = callerChatBot(params)
  return botId ? { ...params, botId } : params
}

export type AskAnnouncer = (ask: AssistantAsk) => void

/** The bots a call acts on, by name, for narrowing "always allow" to some bots. */
function botNamesOf(params: unknown, context: HoldContext): string[] {
  const id = Object.getOwnPropertyDescriptor(params ?? {}, 'botId')?.value ?? sessionBot(params)
  const bot = context.runtime?.bots.list().find((entry) => entry.id === id)
  return bot ? [bot.name] : []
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
  if (
    request.method === SOUL_PROPOSAL_METHOD ||
    // The handler checks the original local session and returns no provider content.
    request.method === LOCAL_ACCOUNT_ENROLL_STATUS ||
    !assistant ||
    !fromAssistant(request, context, assistant)
  ) {
    return null
  }
  const caller = forkCallerOf(context)
  const named = Object.getOwnPropertyDescriptor(request.params ?? {}, 'callerSessionId')?.value
  const chatSessionId =
    caller.kind === 'bot'
      ? caller.sessionId
      : typeof named === 'string'
        ? named
        : request.orchestrationCompatibilityEvidence?.agentSessionId
  if (willyAuthority(caller, request.method) || assistantOwnerUsesSharedRoute(context)) {
    return null
  }
  const rule = askFirstRule(request.method)
  const explicit =
    assistantOwnerNeedsApproval(context) ||
    requiresExplicitBotApproval(request.method, request.params)
  if (!rule) {
    if (explicit) {
      throw new Error('This action needs approval in the Orca window.')
    }
    return null
  }
  if (!explicit && rule.applies && !(await rule.applies(request.params, context))) {
    return null
  }
  const params = namingCallerBot(
    request.method,
    (await rule.prepare?.(request.params, context)) ?? request.params
  )
  const snapshot = await rule.snapshot?.(params, context)
  const kind =
    rule.kind?.(request.params, context) ?? ASK_FIRST_COMMANDS[request.method]?.kind ?? 'ask'
  const summary = rule.summary(params, snapshot)
  const botNames = botNamesOf(params, context)
  const call = {
    method: request.method,
    kind,
    summary,
    chatSessionId: chatSessionId ?? null,
    botNames,
    recipients: rule.recipients?.(params, snapshot) ?? null
  }
  // A chat named only by claim may add a hold but never lift one.
  const proven = caller.kind === 'bot' && caller.botId === assistant
  if (!explicit && proven && context.runtime && !rule.run && allowed(call)) {
    return {
      ranForOwner: await runAllowed(context.runtime, request.method, storedParams(params), summary)
    }
  }
  const queued = queue({
    method: request.method,
    kind,
    summary,
    params: storedParams(params),
    chatSessionId: proven ? caller.sessionId : null,
    ...(proven
      ? { origin: { hostId: 'local', botId: caller.botId, sessionId: caller.sessionId } }
      : {}),
    ...(snapshot === undefined ? {} : { snapshot })
  })
  if (queued.repeat === null) {
    announce(queued.ask)
  }
  if (queued.repeat && queued.ask.origin?.sessionId !== (proven ? caller.sessionId : undefined)) {
    return {
      heldForOwner: {
        askId: queued.ask.id,
        message: 'Orca already recorded this request. Do not retry it.'
      }
    }
  }
  return { heldForOwner: { askId: queued.ask.id, message: heldMessage(queued) } }
}
