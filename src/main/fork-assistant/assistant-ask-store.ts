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
const activeClaims = new WeakMap<ForkStore, Set<string>>()
export const ASK_CHECK_OUTCOME =
  'Orca could not confirm whether this request took effect. Check the original destination before taking another action.'
export const ASK_NOT_SAVED =
  'Orca could not save the approval. Nothing was sent or run. Review the request again.'
const ASK_ALREADY_RUNNING = 'An equivalent request is in progress.'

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
  const asks = store
    .list(ASK)
    .map((record) => record.value)
    .filter(isAsk)
  return asks.map((ask) => {
    const active = activeClaims.get(store)?.has(ask.id)
    if (ask.status !== 'running' || active) {
      return active && ask.status !== 'running'
        ? { ...ask, status: 'running', outcome: undefined }
        : ask
    }
    const interrupted = { ...ask, status: 'interrupted' as const, outcome: ASK_CHECK_OUTCOME }
    store.write(ASK, ask.id, interrupted)
    return interrupted
  })
}

export type QueuedAsk = {
  ask: AssistantAsk
  repeat: 'waiting' | 'running' | 'interrupted' | 'declined' | null
}

function sameOrigin(a: AssistantAsk['origin'], b: AssistantAsk['origin']): boolean {
  return a?.hostId === b?.hostId && a?.botId === b?.botId && a?.sessionId === b?.sessionId
}

function sameEffect(
  a: Pick<AssistantAsk, 'draftTurn' | 'method' | 'fingerprint'>,
  b: AssistantAsk
): boolean {
  return a.draftTurn || b.draftTurn
    ? a.method === b.method && a.draftTurn?.destinationKey === b.draftTurn?.destinationKey
    : a.fingerprint === b.fingerprint
}

function exactVersion(ask: Pick<AssistantAsk, 'method' | 'draftTurn' | 'params'>): string {
  const { params } = ask
  return askFingerprint(
    ask.method,
    ask.draftTurn
      ? [
          ask.draftTurn.destinationKey,
          params && typeof params === 'object' && 'text' in params ? params.text : params
        ]
      : params
  )
}

function closeWaitingCopies(store: ForkStore, ask: AssistantAsk, outcome: string): void {
  for (const copy of readAsks(store)) {
    if (
      copy.id !== ask.id &&
      copy.status === 'waiting' &&
      sameEffect(ask, copy) &&
      (ask.status !== 'declined' || exactVersion(ask) === exactVersion(copy))
    ) {
      store.write(ASK, copy.id, { ...copy, status: 'stale', outcome })
    }
  }
}

/** Where the owner answers an ask: the assistant's Home in the right sidebar lists every waiting ask
 *  with Approve and Decline. The chat holds only a line, so each notice names this place and the ask. */
export const ASK_ANSWER_PLACE = `in Orca: open the assistant's Home in the right sidebar and press Approve or Decline under "Waiting for your OK"`

export function heldMessage({ ask, repeat }: QueuedAsk): string {
  if (repeat === 'declined') {
    return `Not done: your owner declined this (${ask.id}) in the last day. Don't do it another way; ask them in chat if it still matters.`
  }
  if (repeat === 'waiting') {
    return `Not done yet: this is already waiting for your owner's OK as ${ask.id}. Your owner answers it ${ASK_ANSWER_PLACE}. Don't retry it or do it another way.`
  }
  if (repeat === 'running') {
    return `Your owner already approved ${ask.id}. Orca is handling it. Don't retry it.`
  }
  if (repeat === 'interrupted') {
    return `${ASK_CHECK_OUTCOME} Do not repeat ${ask.id} or do it another way.`
  }
  return `Not done yet: your owner approves this first. Orca queued it as ${ask.id} ("${ask.summary}"). Your owner answers it ${ASK_ANSWER_PLACE}. Orca will note their answer in this chat. Don't retry it or do it another way.`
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
  const fingerprint = exactVersion(input)
  const same = readAsks(store).filter((ask) => sameEffect({ ...input, fingerprint }, ask))
  const running = same.find((ask) => ask.status === 'running' || ask.status === 'interrupted')
  if (running) {
    return { ask: running, repeat: running.status === 'running' ? 'running' : 'interrupted' }
  }
  const declined = same.find(
    (ask) =>
      ask.status === 'declined' &&
      now - (ask.answeredAt ?? 0) < ASSISTANT_ASK_DECLINE_MEMORY_MS &&
      exactVersion(ask) === fingerprint
  )
  if (declined) {
    return { ask: declined, repeat: 'declined' }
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

/** Interrupted claims stay visible for verification without offering to repeat the effect. */
export function reviewAsks(store: ForkStore = getActiveForkStore()): AssistantAsk[] {
  const all = readAsks(store)
  const waiting = waitingAsks(store)
  const blocked = all.filter((ask) => ask.status === 'running' || ask.status === 'interrupted')
  return [...waiting, ...blocked].map((ask) => {
    const claim = blocked.find((candidate) => sameEffect(ask, candidate))
    return claim
      ? {
          ...ask,
          decisionUnavailable:
            claim.status === 'interrupted' ? ASK_CHECK_OUTCOME : ASK_ALREADY_RUNNING
        }
      : ask
  })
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
    (answer === 'approve' &&
      readAsks(store).some(
        (copy) =>
          (copy.status === 'running' || copy.status === 'interrupted') && sameEffect(ask, copy)
      ))
  ) {
    return null
  }
  const status: AssistantAskStatus = answer === 'approve' ? 'running' : 'declined'
  const claimed = { ...ask, status, answeredAt: now }
  if (status === 'running') {
    let ids = activeClaims.get(store)
    if (!ids) {
      ids = new Set()
      activeClaims.set(store, ids)
    }
    ids.add(id)
  }
  store.write(ASK, id, claimed)
  if (answer === 'decline') {
    closeWaitingCopies(store, claimed, 'An identical request was declined.')
    recordActivity({ line: `You declined ${id}: ${ask.summary}` }, store, now)
  }
  return claimed
}

/** Record that the owner checked the destination, without claiming how the old effect ended. */
export function markAskChecked(
  id: string,
  version: string,
  matches: (ask: AssistantAsk) => boolean,
  store: ForkStore
): boolean {
  const ask = store.read(ASK, id)
  if (!isAsk(ask) || ask.status !== 'interrupted' || ask.fingerprint !== version || !matches(ask)) {
    return false
  }
  const outcome = 'The owner checked the original destination. A later action needs a new review.'
  store.write(ASK, id, { ...ask, status: 'checked', outcome })
  closeWaitingCopies(store, ask, outcome)
  recordActivity({ line: `You marked ${id} checked.` }, store)
  return true
}

export function finishAsk(
  id: string,
  status: Extract<AssistantAskStatus, 'done' | 'failed' | 'interrupted' | 'waiting'>,
  outcome: string,
  store: ForkStore = getActiveForkStore(),
  mayHaveActed = true
): void {
  const ask = store.read(ASK, id)
  if (isAsk(ask) && ask.status === 'running' && activeClaims.get(store)?.delete(id)) {
    const finished = { ...ask, status, outcome }
    store.write(ASK, id, finished)
    recordAskOutcome(store, finished, mayHaveActed)
  }
}

export async function saveClaimedAskOutcome(
  store: ForkStore,
  id: string,
  status: 'done' | 'failed' | 'interrupted',
  outcome: string
): Promise<string> {
  const ask = store.read(ASK, id)
  const claims = activeClaims.get(store)
  if (!isAsk(ask) || ask.status !== 'running' || !claims?.has(id)) {
    return ASK_CHECK_OUTCOME
  }
  // Keep equivalent decisions blocked while the terminal row is being saved.
  store.write(ASK, id, { ...ask, status, outcome })
  try {
    await store.flush()
  } catch {
    status = 'interrupted'
    outcome = ASK_CHECK_OUTCOME
    store.write(ASK, id, { ...ask, status, outcome })
  }
  claims.delete(id)
  recordAskOutcome(store, { ...ask, status, outcome }, true)
  return outcome
}

function recordAskOutcome(store: ForkStore, ask: AssistantAsk, mayHaveActed: boolean): void {
  if (mayHaveActed && (ask.status === 'done' || ask.status === 'failed')) {
    closeWaitingCopies(store, ask, 'An identical request was approved.')
  }
  const result = ask.status === 'done' ? 'done' : ask.outcome
  recordActivity({ line: `You approved ${ask.id}: ${result}` }, store)
}
