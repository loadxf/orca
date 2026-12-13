import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../native-chat/native-chat-types'
import {
  botItemNeedsYouSend,
  botItemNeedsYouTarget,
  botItemNoteHoldsLatestAsk,
  botItemNoteNeedsYou,
  botItemShapeWithFallbackReplies
} from './bot-item-needs-you-card'
import type { BotItemNoteEntry } from './bot-item-note'
import { foldBotItemNotes } from './bot-item-note-runs'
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
    // A note naming its move is matched by it, whatever note it was folded into.
    expect(botItemNoteHoldsLatestAsk('w1', events, 'e8')).toBe(true)
    expect(botItemNoteHoldsLatestAsk('w8', events, 'e4')).toBe(false)
  })

  it('offers no card when the read holds no move to Needs you', () => {
    expect(botItemNoteHoldsLatestAsk('w4', [])).toBe(false)
    expect(botItemNoteHoldsLatestAsk('w5', events.slice(2, 4))).toBe(false)
  })
})

function botWrite(noteId: string, entries: BotItemNoteEntry[]): NativeChatMessage {
  return {
    id: noteId,
    role: 'system',
    blocks: [],
    timestamp: 1,
    source: 'transcript',
    botItemNote: { noteId, by: 'bot', entries }
  }
}

const moved = (uid: string, eventId?: string): BotItemNoteEntry => ({
  uid,
  number: 1,
  title: uid,
  status: 'needs_you',
  event: 'status',
  from: 'working',
  to: 'needs_you',
  ...(eventId ? { eventId } : {})
})

it('keeps each folded write’s own move, so a later write in the turn still carries its card', () => {
  // One turn: item A added (w1), then A and B moved to Needs you by writes w2 and w3. Older notes
  // name no event: the fold takes each write's from its note id.
  const folded = foldBotItemNotes(
    [
      botWrite('w1', [{ uid: 'a', number: 1, title: 'a', status: 'working', event: 'made' }]),
      botWrite('w2', [moved('a')]),
      botWrite('w3', [moved('b', 'e3')])
    ],
    ['turn', 'turn', 'turn']
  )
  const note = folded[0]!.botItemNote!
  expect(note.noteId).toBe('w1')
  expect(botItemNoteNeedsYou(note)).toEqual([
    { uid: 'a', moveId: 'e2' },
    { uid: 'b', moveId: 'e3' }
  ])
})

describe('botItemNeedsYouTarget', () => {
  const move = event(7, 1, 'status', { from: 'working', to: 'needs_you' })
  const item = (fields: Partial<Parameters<typeof botItemNeedsYouTarget>[0]>) => ({
    status: 'needs_you' as const,
    question: null,
    ...fields
  })

  it('names the question a one-tap answer gives, never plain while one is asked', () => {
    const prose = botItemNeedsYouTarget(
      item({ question: { eventId: 'e5', text: 'Merge them?' } }),
      [move]
    )
    expect(prose).toEqual({ kind: 'prose', questionId: 'e5', text: 'Merge them?' })
    expect(botItemNeedsYouSend(prose!, 'Go ahead')).toMatchObject({
      questionId: 'e5',
      plain: false
    })
    // A bare move is answered plain, by the move: a question asked meanwhile stays open.
    const bare = botItemNeedsYouTarget(item({}), [move])
    expect(botItemNeedsYouSend(bare!, 'Go ahead')).toEqual({ questionId: 'e7', plain: true })
  })

  it('answers nothing it cannot name', () => {
    // Another ask waits on an earlier page; the move isn't read; several questions; not waiting.
    expect(
      botItemNeedsYouTarget(
        item({ question: { eventId: 'e5', text: 'Merge?' }, waitingAsk: 'e3' }),
        []
      )
    ).toBeNull()
    expect(botItemNeedsYouTarget(item({}), [])).toBeNull()
    const two = { question: 'A?', replies: [] }
    expect(
      botItemNeedsYouTarget(
        item({ question: { eventId: 'e5', text: '', decisions: [two, two] } }),
        []
      )
    ).toBeNull()
    expect(botItemNeedsYouTarget(item({ status: 'working' }), [move])).toBeNull()
  })
})

it('gives a question asked with several picks and no options the fallback as one pick', () => {
  const fallback = [{ label: 'Go ahead', recommended: false }]
  const shape = botItemShapeWithFallbackReplies(
    { body: '', decisions: [{ question: 'Which?', replies: [], multi: true }] },
    fallback
  )
  expect(shape.decisions).toEqual([{ question: 'Which?', replies: fallback }])
})
