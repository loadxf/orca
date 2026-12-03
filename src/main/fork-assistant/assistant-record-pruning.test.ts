// The assistant's records that grow per chat and per day are dropped once they can't matter; what
// still decides something (today's marks, a "yours" chat, a queued chat's marker) is kept.
import { describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import { pruneAssistantRecords } from './assistant-record-pruning'

vi.mock('../fork-bots/fork-session-bot', () => ({
  forkSessionBotsInstalled: () => true,
  forkBotOfSession: () => null
}))

const NOW = new Date(2026, 11, 20, 12).getTime()
const DAY = 24 * 60 * 60_000

describe('pruning the assistant’s records', () => {
  it('drops only records that can no longer matter', () => {
    const store = ForkStore.inMemory()
    store.write('assistant.routines.done', 'brief:2026-12-19', true)
    store.write('assistant.routines.done', 'brief:2026-12-01', true)
    store.write('assistant.routines.done', 'prep:2026-12-01T10:00:00+01:00:Standup', true)
    store.write('assistant.review.run', 'recent', NOW - DAY)
    store.write('assistant.review.run', 'old', true)
    store.write('assistant.review.queue', 'queued', { botId: 'b', lastTurnAt: NOW })
    store.write('assistant.review.marker', 'queued', NOW - 200 * DAY)
    store.write('assistant.review.marker', 'quiet', NOW - 200 * DAY)
    store.write('assistant.routines.known', '_started', true)
    store.write('assistant.routines.known', 'gone', true)
    store.write('assistant.routines.known', 'live', true)
    store.write('assistant.chatKind', 'side', 'yours')
    store.write('assistant.chatKind', 'stranger', 'outside')
    store.write('assistant.outsideNeed', 'stranger', NOW)
    store.write('assistant.toolPass', 'fresh', NOW - 60_000)
    store.write('assistant.toolPass', 'expired', NOW - DAY)
    pruneAssistantRecords(store, ['live'], NOW, (id) => id === 'side')
    const keys = (kind: string) => store.list(kind).map((record) => record.key)
    expect(keys('assistant.routines.done')).toEqual(['brief:2026-12-19'])
    expect(keys('assistant.review.run')).toEqual(['recent'])
    expect(keys('assistant.review.marker')).toEqual(['queued'])
    expect(keys('assistant.routines.known')).toEqual(['_started', 'live'])
    expect(keys('assistant.chatKind')).toEqual(['side'])
    expect(keys('assistant.outsideNeed')).toEqual([])
    expect(keys('assistant.toolPass')).toEqual(['fresh'])
  })
})
