import { describe, expect, it } from 'vitest'
import { botItemNoteHoldsLatestAsk } from './bot-item-needs-you-card'
import type { BotItemEvent } from './bot-items'

const bot = { kind: 'bot', botId: 'b', chatId: 'c' } as const
const owner = { kind: 'owner' } as const

function event(
  id: number,
  at: number,
  kind: BotItemEvent['kind'],
  data: Record<string, unknown>
): BotItemEvent {
  return { id: `e${id}`, kind, actor: kind === 'commented' ? owner : bot, data, at }
}

describe('botItemNoteHoldsLatestAsk', () => {
  // Asked at 100 (e3 question, e4 move), answered at 200, asked again at 300 (e7, e8).
  const events = [
    event(3, 100, 'commented', { text: 'Merge it?' }),
    event(4, 100, 'status', { from: 'working', to: 'needs_you' }),
    event(5, 200, 'commented', { text: 'Yes' }),
    event(6, 200, 'status', { from: 'needs_you', to: 'working', cause: 'answer' }),
    event(7, 300, 'commented', { text: 'Tag it?' }),
    event(8, 300, 'status', { from: 'working', to: 'needs_you' })
  ]

  it('gives the card only to the note of the newest ask', () => {
    expect(botItemNoteHoldsLatestAsk('w8', events)).toBe(true)
    expect(botItemNoteHoldsLatestAsk('m7', events)).toBe(true)
    expect(botItemNoteHoldsLatestAsk('w4', events)).toBe(false)
    expect(botItemNoteHoldsLatestAsk('m3', events)).toBe(false)
    // A mail note of a later write than the ask is not the ask's.
    expect(botItemNoteHoldsLatestAsk('m9', events)).toBe(false)
    expect(botItemNoteHoldsLatestAsk('csv-added', events)).toBe(false)
  })

  it('offers no card when the read holds no move to Needs you', () => {
    expect(botItemNoteHoldsLatestAsk('w4', [])).toBe(false)
    expect(botItemNoteHoldsLatestAsk('w5', events.slice(2, 4))).toBe(false)
  })
})
