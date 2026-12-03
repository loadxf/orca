// Plan 9.2 (A41): the chats the review reads. Every finished turn in a bot's chat queues its chat;
// a marker per chat says how far the review has read, so no turn is reviewed twice.
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'

const QUEUE = 'assistant.review.queue'
export const REVIEW_MARKER = 'assistant.review.marker'
export const REVIEW_RUNS = 'assistant.review.run'
const MARKER = REVIEW_MARKER
const RUNS = REVIEW_RUNS

export type QueuedChat = { sessionId: string; botId: string; since: number; lastTurnAt: number }

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

/** A review's own run is never reviewed; kept with when it ran, so old ones can be dropped. */
export function markReviewRun(
  sessionId: string,
  store: ForkStore | null = activeStore(),
  now = Date.now()
): void {
  store?.write(RUNS, sessionId, now)
}

export function isReviewRun(sessionId: string, store: ForkStore | null = activeStore()): boolean {
  return (store?.read(RUNS, sessionId) ?? undefined) !== undefined
}

/** Whether a chat is still queued for the review. */
export function isQueuedForReview(sessionId: string, store: ForkStore): boolean {
  return store.read(QUEUE, sessionId) !== undefined
}

/** Queues a bot's chat (not an agent's, not a review run) whose turn just ended. */
export function noteFinishedTurn(
  sessionId: string,
  completedAt: number,
  store: ForkStore | null = activeStore(),
  botOfChat: (sessionId: string) => { botId: string; agent: boolean } | null = forkBotOfSession
): void {
  const owner = botOfChat(sessionId)
  if (!store || !owner || owner.agent || isReviewRun(sessionId, store)) {
    return
  }
  store.write(QUEUE, sessionId, { botId: owner.botId, lastTurnAt: completedAt })
}

function marker(store: ForkStore, sessionId: string): number {
  const value = store.read(MARKER, sessionId)
  return typeof value === 'number' ? value : 0
}

/** The chats with turns the review hasn't read, oldest change first. */
export function chatsToReview(store: ForkStore | null = activeStore()): QueuedChat[] {
  if (!store) {
    return []
  }
  return store
    .list(QUEUE)
    .flatMap((record): QueuedChat[] => {
      const value: unknown = record.value
      if (
        typeof value !== 'object' ||
        value === null ||
        !('botId' in value) ||
        !('lastTurnAt' in value)
      ) {
        return []
      }
      const { botId, lastTurnAt } = value
      const since = marker(store, record.key)
      return typeof botId === 'string' && typeof lastTurnAt === 'number' && lastTurnAt > since
        ? [{ sessionId: record.key, botId, since, lastTurnAt }]
        : []
    })
    .sort((a, b) => a.lastTurnAt - b.lastTurnAt)
}

/** After a review: a chat is read up to where every run that had its lines was written (the least
 *  of their `until`s); a chat whose read gave no lines is read through; a chat in a run that was not
 *  written, or whose read failed, stays where it was. */
export function markChatsReviewed(
  chats: readonly Pick<QueuedChat, 'sessionId' | 'lastTurnAt'>[],
  runs: readonly { key: string; until: Readonly<Record<string, number>> }[],
  written: ReadonlySet<string>,
  store: ForkStore | null = activeStore()
): void {
  for (const chat of chats) {
    const its = runs.filter((run) => run.until[chat.sessionId] !== undefined)
    if (its.length === 0) {
      markReviewed(chat.sessionId, chat.lastTurnAt, store)
    } else if (its.every((run) => written.has(run.key))) {
      markReviewed(chat.sessionId, Math.min(...its.map((run) => run.until[chat.sessionId]!)), store)
    }
  }
}

/** The review has read this chat up to `until`; a chat read through is dropped from the queue. */
export function markReviewed(
  sessionId: string,
  until: number,
  store: ForkStore | null = activeStore()
): void {
  store?.write(MARKER, sessionId, until)
  const queued: unknown = store?.read(QUEUE, sessionId)
  if (
    typeof queued === 'object' &&
    queued !== null &&
    'lastTurnAt' in queued &&
    typeof queued.lastTurnAt === 'number' &&
    queued.lastTurnAt <= until
  ) {
    store?.delete(QUEUE, sessionId)
  }
}
