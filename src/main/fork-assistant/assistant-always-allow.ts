// Plan 5.3 and 17 (A33): "always allow", per kind, set only by the owner in the window. A kind that is
// on runs without asking, as the owner would (so owner-only commands work), and goes on the activity
// list. It can be narrowed: email to these addresses only, changes to these bots only. Never offered
// for project settings, a bot's agent rules, what a bot can reach, or spending; never applies to what
// began with a stranger (outside chats ask by Orca's own hand, not through here) nor, for a while, in
// a chat that just read what an outside chat wrote.
import type { AlwaysAllowSettings } from '../../shared/fork-assistant/assistant-asks'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'

const ALWAYS = 'assistant.alwaysAllow'
const TAINT = 'assistant.taint'
/** How long a chat that read an outside chat's notes or tasks gets no "always allow". */
export const TAINT_MS = 30 * 60_000

export const ALWAYS_ALLOW_KINDS = [
  'send-outside',
  'shared-work',
  'delete',
  'change-bot',
  'schedule'
] as const
export type AlwaysAllowKind = (typeof ALWAYS_ALLOW_KINDS)[number]
export type { AlwaysAllowSettings }

const isAlwaysAllowKind = (kind: string): kind is AlwaysAllowKind =>
  ALWAYS_ALLOW_KINDS.some((allowed) => allowed === kind)

/** A bot's agent rules and permission prompts need explicit human consent. */
const NEVER = new Set(['bots.fork.setBotAgentRules', 'agentSession.respondToApproval'])

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

export function readAlwaysAllow(store: ForkStore | null = activeStore()): AlwaysAllowSettings {
  return alwaysAllowSettings(store?.read(ALWAYS, 'settings'))
}

/** Only the kinds that may be allowed, each with its narrowing as strings. */
function alwaysAllowSettings(value: unknown): AlwaysAllowSettings {
  if (typeof value !== 'object' || value === null) {
    return {}
  }
  const settings: AlwaysAllowSettings = {}
  for (const kind of ALWAYS_ALLOW_KINDS) {
    const entry: unknown = Object.getOwnPropertyDescriptor(value, kind)?.value
    if (typeof entry === 'object' && entry !== null && 'on' in entry && entry.on === true) {
      const only = 'only' in entry && Array.isArray(entry.only) ? entry.only : []
      settings[kind] = {
        on: true,
        only: only.filter((item): item is string => typeof item === 'string')
      }
    }
  }
  return settings
}

/** Only from the window (the IPC checks its frame); the assistant has no command that reaches it. */
export function writeAlwaysAllow(settings: unknown, store: ForkStore | null = activeStore()): void {
  store?.write(ALWAYS, 'settings', alwaysAllowSettings(settings))
}

export function taintChat(
  sessionId: string,
  store: ForkStore | null = activeStore(),
  now = Date.now()
): void {
  store?.write(
    TAINT,
    createChatOrcaSessionIdResolver()(sessionId),
    Math.max(now, assistantChatTaintTime(sessionId, store) + 1)
  )
}

export function assistantChatTainted(
  sessionId: string | null,
  store: ForkStore | null = activeStore(),
  now = Date.now()
): boolean {
  if (sessionId && !store) {
    return true
  }
  return now - assistantChatTaintTime(sessionId, store) < TAINT_MS
}

export function assistantChatTaintTime(
  sessionId: string | null,
  store: ForkStore | null = activeStore()
): number {
  const root = sessionId ? createChatOrcaSessionIdResolver()(sessionId) : null
  const at = root ? store?.read(TAINT, root) : undefined
  // A prior build stored this observation under the raw successor ID.
  const prior = sessionId && sessionId !== root ? store?.read(TAINT, sessionId) : undefined
  return Math.max(
    typeof at === 'number' && Number.isFinite(at) ? at : -Infinity,
    typeof prior === 'number' && Number.isFinite(prior) ? prior : -Infinity
  )
}

const EMAIL = /[^\s<>"',;:()]+@[^\s<>"',;:()]+\.[a-z]{2,}/gi

/** Whether a held call may run without asking: its kind is on, its narrowing covers it, and its chat
 *  hasn't just read what an outside chat wrote. `botNames`: the bots it acts on, by name;
 *  `recipients`: who it reaches, or null for a command that names none (a post, a comment). */
export function alwaysAllows(
  call: {
    method: string
    kind: string
    chatSessionId: string | null
    botNames: readonly string[]
    recipients: readonly string[] | null
  },
  store: ForkStore | null = activeStore(),
  now = Date.now()
): boolean {
  if (NEVER.has(call.method) || assistantChatTainted(call.chatSessionId, store, now)) {
    return false
  }
  const setting = isAlwaysAllowKind(call.kind) ? readAlwaysAllow(store)[call.kind] : undefined
  if (!setting?.on) {
    return false
  }
  if (setting.only.length === 0) {
    return true
  }
  const allowed = new Set(setting.only.map((item) => item.trim().toLowerCase()))
  if (call.kind === 'send-outside') {
    const people = call.recipients?.join(', ').match(EMAIL) ?? []
    return people.length > 0 && people.every((person) => allowed.has(person.toLowerCase()))
  }
  return call.botNames.length > 0 && call.botNames.every((name) => allowed.has(name.toLowerCase()))
}
