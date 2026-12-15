import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, expect, it } from 'vitest'
import type { NativeChatActivityJoin } from '../../../../../../src/shared/native-chat/transcript/events/native-chat-activity-rows'
import type { NativeChatMessage } from '../../../../../../src/shared/native-chat/native-chat-types'
import { foldMobileBotRequestMail } from '../bot-cards/mobile-bot-request-folded-mail'
import { useMobileNativeChatTranscriptRows } from './use-mobile-native-chat-transcript-rows'
import { useMobileNativeChatTurnDisclosure } from './use-mobile-native-chat-turn-disclosure'

// A bot asks another bot, gets its answer as mail, then comments on an item: three one-line rows.
const rows: NativeChatMessage[] = [
  {
    id: 'request',
    role: 'system',
    source: 'transcript',
    timestamp: 1,
    blocks: [
      {
        type: 'text',
        text: 'Asked Librarian: Verify the SOUL.md proposal',
        presentation: 'bot-request',
        botRequest: {
          toBotId: 'bot-librarian',
          toBotName: 'Librarian',
          purpose: 'question',
          subject: 'Verify the SOUL.md proposal',
          messageId: 'request-mail'
        }
      }
    ]
  },
  {
    id: 'answer',
    role: 'user',
    source: 'transcript',
    timestamp: 2,
    from: {
      kind: 'agent',
      senders: [],
      orchestration: {
        message: 'mail-notice',
        mailbox: 'bot-willy',
        dispatchId: null,
        messages: [{ messageId: 'answer-mail', runId: 'run-1', from: 'bot-librarian' }]
      }
    },
    blocks: [{ type: 'text', text: 'You have 1 orchestration message.' }]
  },
  {
    id: 'note',
    role: 'system',
    source: 'transcript',
    timestamp: 3,
    blocks: [],
    botItemNote: {
      noteId: 'note-1',
      by: 'bot',
      entries: [
        {
          uid: 'item-1',
          number: 1,
          title: 'Test a live SOUL.md proposal for Librarian',
          status: 'done',
          event: 'commented',
          text: 'Verified.'
        }
      ]
    }
  }
]

let renderer: ReactTestRenderer | null = null
let joins: [number, NativeChatActivityJoin][] = []

afterEach(() => {
  act(() => renderer?.unmount())
  renderer = null
})

function Harness() {
  const { activityJoins } = useMobileNativeChatTranscriptRows({
    enabled: true,
    rows,
    turnKeys: rows.map(() => 'turn'),
    receipts: null,
    undrawnRows: new Set(),
    completedByTurn: {},
    expandedTurnKeys: new Set(),
    liveReasoningId: undefined,
    turnDiffs: new Map()
  })
  joins = [...activityJoins]
  return null
}

// A folded row draws nothing, so its join margins would pull the rows around it on top of each other.
it('drops mail folded into its request card from the joins, so the card meets the next line', () => {
  act(() => {
    renderer = create(createElement(Harness))
  })
  expect(joins).toEqual([
    [0, 'below'],
    [1, 'both'],
    [2, 'above']
  ])
  act(() => foldMobileBotRequestMail(['answer-mail']))
  expect(joins).toEqual([
    [0, 'below'],
    [2, 'above']
  ])
})

// Turn 1 asks; Turn 2 opens on the answer's mail and settles, so the mail row draws its "Worked for"
// bar below it, and nothing else once the request card folds the mail in.
const twoTurns: NativeChatMessage[] = [
  {
    id: 'ask-2t',
    role: 'user',
    source: 'transcript',
    timestamp: 11,
    blocks: [{ type: 'text', text: 'Ask Librarian to verify the proposal' }]
  },
  {
    ...rows[0]!,
    id: 'request-2t',
    timestamp: 12,
    blocks: [
      {
        type: 'text',
        text: 'Asked Librarian: Verify the SOUL.md proposal',
        presentation: 'bot-request',
        botRequest: {
          toBotId: 'bot-librarian',
          toBotName: 'Librarian',
          purpose: 'question',
          subject: 'Verify the SOUL.md proposal',
          messageId: 'request-mail-2t'
        }
      }
    ]
  },
  {
    ...rows[1]!,
    id: 'answer-2t',
    timestamp: 13,
    from: {
      kind: 'agent',
      senders: [],
      orchestration: {
        message: 'mail-notice',
        mailbox: 'bot-willy',
        dispatchId: null,
        messages: [{ messageId: 'answer-mail-2t', runId: 'run-2t', from: 'bot-librarian' }]
      }
    }
  },
  { ...rows[2]!, id: 'note-2t', timestamp: 14 }
]
const settledTurns = new Map([['answer-2t', { startedAt: 13, workedSeconds: 60 }]])
let turnRows: { id: string; activityJoin?: NativeChatActivityJoin; bar: boolean }[] = []

function TwoTurnHarness() {
  const { listMessages, resolveRow } = useMobileNativeChatTurnDisclosure({
    messages: twoTurns,
    enabled: true,
    isWorking: false,
    settledTurns,
    scopeKey: 'two-turns'
  })
  turnRows = listMessages.map((message, index) => {
    const row = resolveRow(index, message)
    return {
      id: message.id,
      ...(row.activityJoin ? { activityJoin: row.activityJoin } : {}),
      bar: row.turnStatus != null
    }
  })
  return null
}

it('keeps the request card off the bar its folded answer mail still draws', () => {
  act(() => {
    renderer = create(createElement(TwoTurnHarness))
  })
  expect(turnRows).toEqual([
    { id: 'ask-2t', bar: false },
    { id: 'request-2t', activityJoin: 'below', bar: false },
    { id: 'answer-2t', activityJoin: 'above', bar: true },
    { id: 'note-2t', bar: false }
  ])
  act(() => foldMobileBotRequestMail(['answer-mail-2t']))
  expect(turnRows).toEqual([
    { id: 'ask-2t', bar: false },
    { id: 'request-2t', bar: false },
    { id: 'answer-2t', bar: true },
    { id: 'note-2t', bar: false }
  ])
})

// The page list keeps its row renderer while the reader scrolls, so a fold during the hold must not
// collapse a row whose held margins still join it; the held and fresh snapshots each agree.
const twoMails: NativeChatMessage[] = [
  { ...rows[0]!, id: 'request-held' },
  ...['held-mail-1', 'held-mail-2'].map((messageId, at) => ({
    ...rows[1]!,
    id: `answer-held-${at}`,
    from: {
      kind: 'agent' as const,
      senders: [],
      orchestration: {
        message: 'mail-notice' as const,
        mailbox: 'bot-willy',
        dispatchId: null,
        messages: [{ messageId, runId: `run-held-${at}`, from: 'bot-librarian' }]
      }
    }
  })),
  { ...rows[2]!, id: 'note-held' }
]
type Snapshot = ReturnType<typeof useMobileNativeChatTurnDisclosure>
let snapshot: Snapshot | null = null

function HeldHarness() {
  snapshot = useMobileNativeChatTurnDisclosure({
    messages: twoMails,
    enabled: true,
    isWorking: false,
    settledTurns: new Map(),
    scopeKey: 'held'
  })
  return null
}

function drawnRows({ listMessages, resolveRow }: Snapshot) {
  return listMessages.map((message, index) => {
    const row = resolveRow(index, message)
    return { id: message.id, join: row.activityJoin, folded: row.foldedIntoRequest }
  })
}

it("reads a held row's fold and its joins from one snapshot", () => {
  act(() => {
    renderer = create(createElement(HeldHarness))
  })
  const held = snapshot!
  act(() => foldMobileBotRequestMail(['held-mail-1', 'held-mail-2']))
  expect(drawnRows(held)).toEqual([
    { id: 'request-held', join: 'below', folded: false },
    { id: 'answer-held-0', join: 'both', folded: false },
    { id: 'answer-held-1', join: 'both', folded: false },
    { id: 'note-held', join: 'above', folded: false }
  ])
  expect(drawnRows(snapshot!)).toEqual([
    { id: 'request-held', join: 'below', folded: false },
    { id: 'answer-held-0', join: undefined, folded: true },
    { id: 'answer-held-1', join: undefined, folded: true },
    { id: 'note-held', join: 'above', folded: false }
  ])
})
