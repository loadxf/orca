import { translate } from '@/i18n/i18n'
import { readBots } from '@/lib/bot-catalog-snapshot'
import { BoundedMap } from '../../../../shared/collections/bounded-map'
import type {
  AssistantAsk,
  AssistantAskAnswer,
  AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'

export type AssistantAskChoice = 'approve' | 'decline' | 'check'
type ProcessingAsk = { ask: AssistantAsk; scope: AssistantAskScope; choice: AssistantAskChoice }
type RecoveryStatus = 'waiting' | 'decline-only' | 'interrupted'
type Recovery = Omit<ProcessingAsk, 'ask'> & {
  origin: AssistantAsk['origin']
  latestRead: number
  blockedThrough: number
  status: RecoveryStatus | null
  scopes: Set<string>
  dismissUncertainty?: () => void
}
type Decision = { fingerprint: string; recovery: Recovery | null }
let processing: ReadonlyMap<string, ProcessingAsk> = new Map()
const decisions = new BoundedMap<string, Decision>({ maxEntries: 1024 })
const listeners = new Set<() => void>()
const recoveryListeners = new Set<() => void>()
let readSequence = 0
let recoverySnapshot = { decision: (id: string) => decisions.peek(id) }

export function subscribeAssistantAskProcessing(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(next: ReadonlyMap<string, ProcessingAsk>) {
  processing = next
  listeners.forEach((listener) => listener())
}

export const getAssistantAskProcessing = () => processing
export const getAssistantAskRecovery = () => recoverySnapshot

export function subscribeAssistantAskRecovery(listener: () => void) {
  recoveryListeners.add(listener)
  return () => recoveryListeners.delete(listener)
}

function keyForScope(scope: AssistantAskScope): string {
  return 'sessionId' in scope ? `session:${scope.sessionId}` : `bot:${scope.botId}`
}

function coversRecovery(scope: AssistantAskScope, key: string, recovery: Recovery): boolean {
  if (key === keyForScope(recovery.scope)) {
    return true
  }
  const { origin } = recovery
  if (!origin) {
    return false
  }
  if ('botId' in scope) {
    return origin.botId === scope.botId
  }
  return (
    scope.sessionId ===
    (origin.sessionId ??
      readBots().find((bot) => bot.hostId === 'local' && bot.id === origin.botId)?.chatSessionId)
  )
}

function recoveryStatus(
  ask: AssistantAsk | undefined,
  choice: AssistantAskChoice
): RecoveryStatus | null {
  if (ask?.status === 'interrupted') {
    return 'interrupted'
  }
  if (choice === 'check' || ask?.status !== 'waiting' || ask.decisionUnavailable) {
    return null
  }
  if (!ask.approvalUnavailable) {
    return 'waiting'
  }
  return choice === 'decline' ? 'decline-only' : null
}

/** A late result from a parallel scope cannot restore a control after a newer read blocked it. */
export function reconcileAssistantAskRead(
  scope: AssistantAskScope,
  sequence: number,
  asks: readonly AssistantAsk[]
) {
  const key = keyForScope(scope)
  let updated = false
  for (const [id, { fingerprint, recovery }] of decisions.entries()) {
    if (!recovery || sequence <= recovery.blockedThrough || !coversRecovery(scope, key, recovery)) {
      continue
    }
    const matched = asks.find((ask) => ask.id === id && ask.fingerprint === fingerprint)
    const status = recoveryStatus(matched, recovery.choice)
    if (sequence < recovery.latestRead && status !== recovery.status) {
      continue
    }
    if (status !== recovery.status) {
      recovery.blockedThrough = recovery.latestRead
      recovery.scopes.clear()
      recovery.status = status
    }
    recovery.latestRead = Math.max(recovery.latestRead, sequence)
    if (status) {
      recovery.scopes.add(key)
      if (status !== 'interrupted') {
        recovery.dismissUncertainty?.()
        recovery.dismissUncertainty = undefined
      }
    } else {
      recovery.blockedThrough = recovery.latestRead
    }
    updated = true
  }
  if (updated) {
    recoverySnapshot = { ...recoverySnapshot }
    recoveryListeners.forEach((listener) => listener())
  }
}

export function authorizedRecovery(
  recovery: Recovery,
  key: string,
  ask: AssistantAsk,
  sequence?: number
): boolean {
  return (
    (sequence === undefined || sequence > recovery.blockedThrough) &&
    recovery.scopes.has(key) &&
    recovery.status !== null &&
    recovery.status === recoveryStatus(ask, recovery.choice)
  )
}

export function startAssistantAskRead(): number {
  return ++readSequence
}

function canSubmitRecovered(status: RecoveryStatus | null, choice: AssistantAskChoice): boolean {
  return choice === 'check'
    ? status === 'interrupted'
    : status === 'waiting' || (status === 'decline-only' && choice === 'decline')
}

function rememberUnknown(
  ask: AssistantAsk,
  scope: AssistantAskScope,
  choice: AssistantAskChoice,
  dismissUncertainty?: () => void
) {
  decisions.set(ask.id, {
    fingerprint: ask.fingerprint,
    recovery: {
      origin: ask.origin,
      scope,
      choice,
      latestRead: readSequence,
      blockedThrough: readSequence,
      status: null,
      scopes: new Set(),
      dismissUncertainty
    }
  })
}

export async function answerAssistantAsk(
  scope: AssistantAskScope,
  ask: AssistantAsk,
  choice: AssistantAskChoice,
  dismissUncertainty?: () => void
): Promise<AssistantAskAnswer | { ok: false; ignored: true; message: string }> {
  const { id, fingerprint } = ask
  const previous = decisions.peek(id)
  const recovery = previous?.recovery
  if (
    processing.has(id) ||
    (recovery && previous.fingerprint !== fingerprint) ||
    (previous?.fingerprint === fingerprint &&
      (!recovery ||
        !authorizedRecovery(recovery, keyForScope(scope), ask) ||
        !canSubmitRecovered(recovery.status, choice)))
  ) {
    return {
      ok: false,
      ignored: true,
      message: translate(
        'fork.assistant.asks.busy',
        'This review is no longer available to submit.'
      )
    }
  }
  if (previous?.fingerprint === fingerprint) {
    decisions.delete(id)
    recovery?.dismissUncertainty?.()
  }
  publish(new Map(processing).set(id, { ask, scope, choice }))
  try {
    const api = window.api.forkBots
    const versioned = { id, scope, version: fingerprint }
    const result = await (choice === 'check'
      ? api.markAskChecked(versioned)
      : choice === 'approve'
        ? api.approveAsk(versioned)
        : api.declineAsk(versioned))
    if (result.ok) {
      decisions.set(id, { fingerprint, recovery: null })
    } else if (result.outcomeUnknown) {
      rememberUnknown(ask, scope, choice, dismissUncertainty)
    }
    return result
  } catch (error) {
    rememberUnknown(ask, scope, choice, dismissUncertainty)
    throw error
  } finally {
    const next = new Map(processing)
    next.delete(id)
    publish(next)
  }
}
