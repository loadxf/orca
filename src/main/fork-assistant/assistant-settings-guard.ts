// Decision 33 and plan 3.1: the assistant cannot be deleted, and only the owner changes its settings,
// what it can reach and the schedules that run it. It changes its own memory and its own schedules
// freely (decision 36). Judged on every call, from A06's classification.
import { botOfSession } from '../bots/bot-session-tabs'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import type { RpcContext } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'
import { classifyCommand } from './command-classification'
import { assistantOwnerNeedsApproval, assistantOwnerUsesSharedRoute } from './assistant-owner-turn'
import { willyAuthority } from './willy-owner-authority'

export const ASSISTANT_NOT_DELETABLE =
  'assistant_not_deletable: the assistant is part of Orca and can’t be deleted. Pause it instead.'
export const ASSISTANT_OWNER_ONLY =
  'assistant_owner_only: only you change the assistant’s settings, what it can reach and the schedules that run it, in the Orca window or on a phone or computer marked as yours.'

const GUARDED_KINDS: ReadonlySet<string> = new Set([
  'change-bot',
  'bot-reach',
  'schedule',
  'delete'
])

const ITS_OWN_THINGS: ReadonlySet<string> = new Set([
  'bots.memory.edit',
  'bots.memory.undo',
  'bots.memory.forget',
  'bots.tidyUp.now',
  'bots.tidyUp.undo',
  'bots.work.forget',
  'bots.chat.reset',
  'automation.create',
  'automation.update',
  'automation.delete'
])

type GuardContext = Pick<RpcContext, 'caller' | 'runtime'>

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** Every bot the call names: directly, by the chat it names, or by the schedule it changes. */
function namedBotIds(method: string, params: unknown, context: GuardContext): string[] {
  const { runtime } = context
  const ids = [
    text(field(params, 'botId')),
    text(field(field(params, 'bot'), 'botId')),
    text(field(field(field(params, 'updates'), 'bot'), 'botId'))
  ]
  const session = text(field(params, 'callerSessionId'))
  if (session && runtime.bots.enabled()) {
    ids.push(botOfSession(runtime.bots, session)?.id)
  }
  const automationId = method.startsWith('automation.') ? text(field(params, 'id')) : undefined
  if (automationId) {
    try {
      ids.push(runtime.showAutomation(automationId).bot?.botId)
    } catch {
      // No such schedule: the call fails on its own.
    }
  }
  return ids.filter((id): id is string => id !== undefined)
}

export function assertAssistantSettingsCaller(
  method: string,
  params: unknown,
  context: GuardContext,
  assistant: () => string | null = assistantBotId
): void {
  const assistantId = assistant()
  if (!assistantId) {
    return
  }
  const named = namedBotIds(method, params, context)
  if (!named.includes(assistantId)) {
    return
  }
  if (method === 'bots.delete') {
    throw new Error(ASSISTANT_NOT_DELETABLE)
  }
  const caller = forkCallerOf(context)
  if (
    willyAuthority(caller, method) ||
    assistantOwnerUsesSharedRoute(context) ||
    assistantOwnerNeedsApproval(context)
  ) {
    return
  }
  if (!GUARDED_KINDS.has(classifyCommand(method).kind) || isOwnerRpcCaller(context.caller)) {
    return
  }
  const itself = caller.kind === 'bot' && caller.botId === assistantId && !caller.agent
  // What it can reach, itself included, is an ask (plan 5.1): the hold step takes the call.
  if (itself && (ITS_OWN_THINGS.has(method) || classifyCommand(method).kind === 'bot-reach')) {
    return
  }
  throw new Error(ASSISTANT_OWNER_ONLY)
}
