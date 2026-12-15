// Plan 5.2 and 17 (A19): an ask is a command the assistant made that waits for the owner's OK. Orca
// keeps a copy of exactly what would be done; the assistant hears "queued for your owner".

export type AssistantAskStatus =
  | 'waiting'
  | 'running'
  | 'interrupted'
  | 'checked'
  | 'done'
  | 'failed'
  | 'declined'
  | 'stale'

export type AssistantAskOrigin = {
  hostId: 'local'
  botId: string
  sessionId: string | null
}

/** A bot's Home inbox, or one exact chat on this installation. */
export type AssistantAskScope = { hostId: 'local' } & ({ botId: string } | { sessionId: string })

export type AssistantAsk = {
  id: string
  method: string
  /** The ask-first kind (send-outside, delete, change-bot, ...). */
  kind: string
  /** One line for the owner: what would be done. */
  summary: string
  /** A copy of the command's params, without the caller's token. */
  params: unknown
  /** What the target looked like when asked, for kinds whose target can change before approval. */
  snapshot?: unknown
  /** Where Orca writes notices. Older records also used this for Home routing. */
  chatSessionId: string | null
  origin?: AssistantAskOrigin
  draftTurn?: { epoch: string; turnId: string; sequence: number; destinationKey: string }
  /** Host-supplied display context. The approval handler verifies the route and payload separately. */
  draftReview?: { action: 'reply' | 'handoff'; destination: string }
  fingerprint: string
  createdAt: number
  status: AssistantAskStatus
  answeredAt?: number
  /** What happened when it ran, or why it did not. */
  outcome?: string
  /** Desktop read projection. A draft without send proof can still be declined. */
  approvalUnavailable?: string
  /** No decision is safe while another claim owns the effect or its result is unknown. */
  decisionUnavailable?: string
}

/** A line of the assistant's activity list (plan 5.6). */
export type AssistantActivity = {
  id: string
  at: number
  /** What happened and why, in one line. */
  line: string
  sourceKey?: string
  /** A file it changed, and what it held before (null: it didn't exist). `added`: the text it
   *  appended, the only thing undo removes; `afterHash`: the file right after a whole-file change,
   *  so undo refuses once anything else changed it. */
  undo?: { path: string; previous: string | null; added?: string; afterHash?: string }
  undone?: true
}

/** Plan 5.3: per kind, whether the assistant may do it without asking, and to whom or which bots. */
export type AlwaysAllowSettings = Partial<
  Record<
    'send-outside' | 'shared-work' | 'delete' | 'change-bot' | 'schedule',
    { on: boolean; only: string[] }
  >
>

/** Plan 4.2: the provider check's result, line by line. */
export type ProviderCheck = {
  agent: string
  at: number
  lines: { name: string; ok: boolean; detail: string }[]
}

/** Plan 7.2: the hour each gather routine runs at when the owner set none. */
export const ROUTINE_DEFAULT_HOURS: Readonly<Record<string, number>> = {
  brief: 8,
  summary: 18,
  triage: 13,
  prep: 0
}

/** A whole hour 0–23 typed in a field, or null for anything else (empty included). */
export function typedHour(text: string): number | null {
  const hour = text.trim() === '' ? Number.NaN : Number(text)
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null
}

/** Plan 7.4: quiet hours, the level of unprompted messages, and daily caps. */
export type AssistantLimits = {
  level: 'off' | 'suggestions' | 'messages'
  quietFrom: number
  quietUntil: number
  messagesPerDay: number
  routineRunsPerDay: number
  reviewRunsPerDay: number
}

/** An answer to an ask from the window: whether Orca took it, and why not. */
export type AssistantAskAnswer =
  | { ok: true }
  | { ok: false; message: string; outcomeUnknown?: true }

export function askMatchesScope(
  ask: AssistantAsk,
  scope: { botId: string; sessionId?: string },
  homeSessionId: string | null,
  legacyBotId: string | null
): boolean {
  if (!ask.origin) {
    return scope.sessionId === undefined && scope.botId === legacyBotId
  }
  if (ask.origin.hostId !== 'local' || ask.origin.botId !== scope.botId) {
    return false
  }
  return (
    scope.sessionId === undefined || scope.sessionId === (ask.origin.sessionId ?? homeSessionId)
  )
}

/** Shortens text for an ask's one line, marking the cut so the owner knows to open the full call. */
export function clipForOwner(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}… (cut)` : text
}

/** What a held command returns instead of its own result. */
export type HeldForOwner = { heldForOwner: { askId: string; message: string } }

/** Unanswered asks are dropped after a week. */
export const ASSISTANT_ASK_STALE_MS = 7 * 24 * 60 * 60 * 1000
/** A declined ask is not asked again for a day. */
export const ASSISTANT_ASK_DECLINE_MEMORY_MS = 24 * 60 * 60 * 1000

export function heldForOwnerMessage(result: unknown): string | null {
  if (typeof result !== 'object' || result === null || !('heldForOwner' in result)) {
    return null
  }
  const held = result.heldForOwner
  return typeof held === 'object' &&
    held !== null &&
    'message' in held &&
    typeof held.message === 'string'
    ? held.message
    : null
}
