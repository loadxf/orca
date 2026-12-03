// Plan 13: a chat is not reviewed twice; agents' sessions and the review's own runs are not queued.
import { describe, expect, it } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import {
  chatsToReview,
  markChatsReviewed,
  markReviewRun,
  markReviewed,
  noteFinishedTurn
} from './assistant-review-queue'

const owners: Record<string, { botId: string; agent: boolean }> = {
  chat: { botId: 'builder', agent: false },
  worker: { botId: 'builder', agent: true },
  review: { botId: 'assistant', agent: false }
}
const botOf = (id: string) => owners[id] ?? null

describe('the review queue', () => {
  it('queues a chat once per change and drops it once read through', () => {
    const store = ForkStore.inMemory()
    noteFinishedTurn('chat', 100, store, botOf)
    noteFinishedTurn('worker', 100, store, botOf)
    markReviewRun('review', store)
    noteFinishedTurn('review', 100, store, botOf)
    expect(chatsToReview(store).map((chat) => chat.sessionId)).toEqual(['chat'])
    markReviewed('chat', 100, store)
    expect(chatsToReview(store)).toEqual([])
    noteFinishedTurn('chat', 200, store, botOf)
    expect(chatsToReview(store)).toEqual([
      { sessionId: 'chat', botId: 'builder', since: 100, lastTurnAt: 200 }
    ])
  })

  it('moves a chat’s marker only as far as every written run read it', () => {
    const store = ForkStore.inMemory()
    for (const id of ['mixed', 'capped', 'empty', 'unwritten']) {
      store.write('assistant.review.queue', id, { botId: 'builder', lastTurnAt: 100 })
    }
    const chats = ['mixed', 'capped', 'empty', 'unwritten'].map((sessionId) => ({
      sessionId,
      lastTurnAt: 100
    }))
    markChatsReviewed(
      chats,
      [
        { key: 'yours', until: { mixed: 100, capped: 40 } },
        { key: 'bots', until: { mixed: 100, unwritten: 100 } }
      ],
      new Set(['yours']),
      store
    )
    expect(chatsToReview(store).map((chat) => [chat.sessionId, chat.since])).toEqual([
      ['capped', 40],
      ['mixed', 0],
      ['unwritten', 0]
    ])
  })
})
