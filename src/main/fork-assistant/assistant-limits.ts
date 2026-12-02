// Plan 7.4 (A40): what keeps the assistant's unasked work in bounds. Quiet hours and a daily cap on
// unprompted messages (banners and pushes it causes), at one of three levels; daily caps on its routine
// runs and on background review runs. Set only by the owner in the window.
import type { AssistantLimits } from '../../shared/fork-assistant/assistant-asks'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'

const LIMITS = 'assistant.limits'
const COUNTS = 'assistant.counts'

export const DEFAULT_ASSISTANT_LIMITS: AssistantLimits = {
  level: 'messages',
  quietFrom: 22,
  quietUntil: 7,
  messagesPerDay: 10,
  routineRunsPerDay: 24,
  reviewRunsPerDay: 6
}

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

const hour = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23
    ? value
    : fallback
const count = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1000
    ? value
    : fallback

export function readAssistantLimits(store: ForkStore | null = activeStore()): AssistantLimits {
  const value: unknown = store?.read(LIMITS, 'settings')
  const get = (key: string): unknown =>
    typeof value === 'object' && value !== null
      ? Object.getOwnPropertyDescriptor(value, key)?.value
      : undefined
  const level = get('level')
  const d = DEFAULT_ASSISTANT_LIMITS
  return {
    level: level === 'off' || level === 'suggestions' || level === 'messages' ? level : d.level,
    quietFrom: hour(get('quietFrom'), d.quietFrom),
    quietUntil: hour(get('quietUntil'), d.quietUntil),
    messagesPerDay: count(get('messagesPerDay'), d.messagesPerDay),
    routineRunsPerDay: count(get('routineRunsPerDay'), d.routineRunsPerDay),
    reviewRunsPerDay: count(get('reviewRunsPerDay'), d.reviewRunsPerDay)
  }
}

/** From the window only; anything out of range falls back to the default. */
export function writeAssistantLimits(
  value: unknown,
  store: ForkStore | null = activeStore()
): void {
  store?.write(LIMITS, 'settings', value)
  store?.write(LIMITS, 'settings', readAssistantLimits(store))
}

export function inQuietHours(limits: AssistantLimits, now: Date): boolean {
  const h = now.getHours()
  return limits.quietFrom <= limits.quietUntil
    ? h >= limits.quietFrom && h < limits.quietUntil
    : h >= limits.quietFrom || h < limits.quietUntil
}

const today = (now: Date) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`

function used(store: ForkStore, kind: string, now: Date): number {
  // Only today's counts are kept.
  for (const record of store.list(COUNTS)) {
    if (!record.key.startsWith(`${today(now)}:`)) {
      store.delete(COUNTS, record.key)
    }
  }
  const value = store.read(COUNTS, `${today(now)}:${kind}`)
  return typeof value === 'number' ? value : 0
}

/** Takes one of today's runs of this kind; false when today's are used up. */
export function takeRun(
  kind: 'routine' | 'review',
  store: ForkStore | null = activeStore(),
  now = new Date()
): boolean {
  if (!store) {
    return true
  }
  const limits = readAssistantLimits(store)
  const cap = kind === 'routine' ? limits.routineRunsPerDay : limits.reviewRunsPerDay
  const done = used(store, kind, now)
  if (done >= cap) {
    return false
  }
  store.write(COUNTS, `${today(now)}:${kind}`, done + 1)
  return true
}

/** A run of the assistant's schedule, refused once today's runs are used up. */
export function assertAssistantRoutineRun(botId: string, assistant: string | null): void {
  if (botId === assistant && !takeRun('routine')) {
    throw new Error(
      'assistant_daily_limit: the assistant has used today’s routine runs; it runs again tomorrow, or raise the limit in its settings.'
    )
  }
}

/** Whether an unprompted message (a banner or push it causes) may go out now; takes one if so. */
export function takeMessage(store: ForkStore | null = activeStore(), now = new Date()): boolean {
  if (!store) {
    return true
  }
  const limits = readAssistantLimits(store)
  if (limits.level !== 'messages' || inQuietHours(limits, now)) {
    return false
  }
  const done = used(store, 'message', now)
  if (done >= limits.messagesPerDay) {
    return false
  }
  store.write(COUNTS, `${today(now)}:message`, done + 1)
  return true
}
