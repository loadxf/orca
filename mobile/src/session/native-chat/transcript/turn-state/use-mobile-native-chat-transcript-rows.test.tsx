import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, expect, it } from 'vitest'
import type { NativeChatActivityJoin } from '../../../../../../src/shared/native-chat/transcript/events/native-chat-activity-rows'
import type { NativeChatMessage } from '../../../../../../src/shared/native-chat/native-chat-types'
import { foldMobileBotRequestMail } from '../bot-cards/mobile-bot-request-folded-mail'
import { useMobileNativeChatTranscriptRows } from './use-mobile-native-chat-transcript-rows'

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
