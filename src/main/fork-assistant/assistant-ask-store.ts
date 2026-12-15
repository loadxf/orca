// Plan 5.2 (A19): the asks, kept in the fork store by id. Two asks for the same thing are one; an
// ask the owner declined is not asked again for a day; an answer is taken once.
import { createHash, randomUUID } from 'node:crypto'
import {
  ASSISTANT_ASK_DECLINE_MEMORY_MS,
  ASSISTANT_ASK_STALE_MS,
  type AssistantAsk,
  type AssistantAskStatus
} from '../../shared/fork-assistant/assistant-asks'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { recordActivity } from './assistant-activity'

const ASK = 'assistant.ask'

function stable(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stable).join(',')}]`
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))
    return `{${entries.map(([key, inner]) => `${JSON.stringify(key)}:${stable(inner)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'undefined'
}

export function askFingerprint(method: string, params: unknown): string {
  return createHash('sha256')
    .update(`${method}\n${stable(params)}`)
    .digest('hex')
}

function isAsk(value: unknown): value is AssistantAsk {
  return typeof value === 'object' && value !== null && 'id' in value && 'status' in value
}

export function readAsks(store: ForkStore = getActiveForkStore()): AssistantAsk[] {
  return store
    .list(ASK)
    .map((record) => record.value)
    .filter(isAsk)
}

export type QueuedAsk = { ask: AssistantAsk; repeat: 'waiting' | 'running' | 'declined' | null }

function sameOrigin(a: AssistantAsk['origin'], b: AssistantAsk['origin']): boolean {
  return a?.hostId === b?.hostId && a?.botId === b?.botId && a?.sessionId === b?.sessionId
}

function closeWaitingCopies(store: ForkStore, ask: AssistantAsk, outcome: string): void {
  for (const copy of readAsks(store)) {
    if (copy.id !== ask.id && copy.fingerprint === ask.fingerprint && copy.status === 'waiting') {
      store.write(ASK, copy.id, { ...copy, status: 'stale', outcome })
    }
  }
}

export function heldMessage({ ask, repeat }: QueuedAsk): string {
  if (repeat === 'declined') {
    return `Not done: your owner declined this (${ask.id}) in the last day. Don't do it another way; ask them in chat if it still matters.`
  }
  if (repeat === 'waiting') {
    return `Not done yet: this is already waiting for your owner's OK as ${ask.id}. Don't retry it or do it another way.`
  }
  if (repeat === 'running') {
    return `Your owner already approved ${ask.id}. Orca is handling it. Don't retry it.`
  }
  return `Not done yet: your owner approves this first. Orca queued it as ${ask.id} ("${ask.summary}") and will note their answer in this chat. Don't retry it or do it another way.`
}

/** Stores a new ask, or returns the waiting or recently declined one for the same thing. */
export function queueAsk(
  input: Pick<
    AssistantAsk,
    | 'method'
    | 'kind'
    | 'summary'
    | 'params'
    | 'chatSessionId'
    | 'origin'
    | 'draftTurn'
    | 'draftReview'
    | 'snapshot'
  >,
  store: ForkStore = getActiveForkStore(),
  now = Date.now()
): QueuedAsk {
  const fingerprint = askFingerprint(input.method, input.draftTurn?.destinationKey ?? input.params)
  const same = readAsks(store).filter((ask) => ask.fingerprint === fingerprint)
  const running = same.find(
    (ask) => ask.status === 'running' && (input.draftTurn || sameOrigin(ask.origin, input.origin))
  )
  if (running) {
    return { ask: running, repeat: 'running' }
  }
  const waiting = same.find(
    (ask) =>
      ask.status === 'waiting' &&
      now - ask.createdAt < ASSISTANT_ASK_STALE_MS &&
      (input.draftTurn || sameOrigin(ask.origin, input.origin))
  )
  if (waiting) {
    const next = input.draftTurn
    const prior = waiting.draftTurn
    if (
      !next ||
      !prior ||
      waiting.origin?.botId !== input.origin?.botId ||
      waiting.origin?.sessionId !== input.origin?.sessionId ||
      next.epoch !== prior.epoch ||
      next.sequence <= prior.sequence
    ) {
      return { ask: waiting, repeat: 'waiting' }
    }
    store.write(ASK, waiting.id, { ...waiting, status: 'stale' })
  }
  const declined = same.find(
    (ask) =>
      ask.status === 'declined' && now - (ask.answeredAt ?? 0) < ASSISTANT_ASK_DECLINE_MEMORY_MS
  )
  if (declined) {
    return { ask: declined, repeat: 'declined' }
  }
  const ask: AssistantAsk = {
    ...input,
    id: `ask-${randomUUID().slice(0, 8)}`,
    fingerprint,
    createdAt: now,
    status: 'waiting'
  }
  store.write(ASK, ask.id, ask)
  recordActivity({ line: `Asked you first (${ask.id}): ${ask.summary}` }, store, now)
  return { ask, repeat: null }
}

/** The asks waiting for an answer, oldest first; an unanswered one past a week goes stale. */
export function waitingAsks(
  store: ForkStore = getActiveForkStore(),
  now = Date.now()
): AssistantAsk[] {
  const waiting: AssistantAsk[] = []
  for (const ask of readAsks(store)) {
    if (ask.status !== 'waiting') {
      continue
    }
    if (ask.method === 'bots.createOffer' || now - ask.createdAt >= ASSISTANT_ASK_STALE_MS) {
      store.write(ASK, ask.id, { ...ask, status: 'stale' })
    } else {
      waiting.push(ask)
    }
  }
  return waiting.sort((a, b) => a.createdAt - b.createdAt)
}

/** Takes the owner's answer once: the waiting ask, now running or declined; null if already answered. */
export function claimAsk(
  id: string,
  answer: 'approve' | 'decline',
  store: ForkStore = getActiveForkStore(),
  now = Date.now(),
  matches: (ask: AssistantAsk) => boolean = () => true
): AssistantAsk | null {
  const ask = store.read(ASK, id)
  if (
    !isAsk(ask) ||
    !matches(ask) ||
    ask.status !== 'waiting' ||
    ask.method === 'bots.createOffer' ||
    now - ask.createdAt >= ASSISTANT_ASK_STALE_MS ||
    readAsks(store).some(
      (copy) => copy.status === 'running' && copy.fingerprint === ask.fingerprint
    )
  ) {
    return null
  }
  const status: AssistantAskStatus = answer === 'approve' ? 'running' : 'declined'
  const claimed = { ...ask, status, answeredAt: now }
  store.write(ASK, id, claimed)
  if (answer === 'decline') {
    closeWaitingCopies(store, claimed, 'An identical request was declined.')
    recordActivity({ line: `You declined ${id}: ${ask.summary}` }, store, now)
  }
  return claimed
}

export function finishAsk(
  id: string,
  status: Extract<AssistantAskStatus, 'done' | 'failed'>,
  outcome: string,
  store: ForkStore = getActiveForkStore(),
  mayHaveActed = true
): void {
  const ask = store.read(ASK, id)
  if (isAsk(ask)) {
    store.write(ASK, id, { ...ask, status, outcome })
    if (mayHaveActed) {
      closeWaitingCopies(store, ask, 'An identical request was approved.')
    }
    recordActivity(
      { line: `You approved ${id}: ${status === 'done' ? 'done' : `not done (${outcome})`}` },
      store
    )
  }
}
