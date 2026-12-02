// Plan 9.2 (A41): the chats the review reads. Every finished turn in a bot's chat queues its chat;
// a marker per chat says how far the review has read, so no turn is reviewed twice.
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'

const QUEUE = 'assistant.review.queue'
const MARKER = 'assistant.review.marker'
const RUNS = 'assistant.review.run'

export type QueuedChat = { sessionId: string; botId: string; since: number; lastTurnAt: number }

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

/** A review's own run is never reviewed. */
export function markReviewRun(sessionId: string, store: ForkStore | null = activeStore()): void {
  store?.write(RUNS, sessionId, true)
}

export function isReviewRun(sessionId: string, store: ForkStore | null = activeStore()): boolean {
  return store?.read(RUNS, sessionId) === true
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
