// The Needs you card in a chat and under a Needs you row: an ask with options, an ask of several, a
// question the agent gave no options (one pick or several), a prose question, and a move to Needs you
// with no question.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { fixtureCos } from '../../../component-fixtures/fixture-bot-panel'
import { stubBots } from '../../../component-fixtures/fixture-bots'
import '../../native-chat/appearance/native-chat-appearance.css'
import { makeTestBotItem } from '../../../../../shared/bots/bot-item.test-fixture'
import { botItemAskText, type BotItemAsk } from '../../../../../shared/bots/bot-item-ask'
import type { BotItem, BotItemEvent } from '../../../../../shared/bots/bot-items'
import { BotItemNeedsYouAnswers } from './BotItemNeedsYouCard'
import type { BotItemViewRead } from './use-bot-item-view'

const asker = { kind: 'bot' as const, botId: fixtureCos.id, chatId: 'chat-home' }
const AT = 1_700_000_000_000

function asked(number: number, data: Record<string, unknown>, title: string) {
  const item = makeTestBotItem(number, {
    title,
    uid: `needs-you-${number}`,
    owner: { botId: fixtureCos.id, name: 'CoS' },
    status: 'needs_you',
    question: { eventId: 'e21', text: typeof data.text === 'string' ? data.text : '' },
    lastEventId: 'e22'
  })
  const events: BotItemEvent[] = [
    { id: 'e21', kind: 'commented', actor: asker, data, at: AT },
    {
      id: 'e22',
      kind: 'status',
      actor: asker,
      data: { from: 'working', to: 'needs_you' },
      at: AT
    }
  ]
  return { item, events }
}

function ask(ask: BotItemAsk) {
  return { ask, text: botItemAskText(ask) }
}

const CASES: Record<string, { item: BotItem; events: BotItemEvent[] }> = {
  options: asked(
    12,
    ask({
      context: 'The reviewer is out until Monday.',
      questions: [
        {
          prompt: 'Merge without the review?',
          options: [{ label: 'Merge now' }, { label: 'Wait for Monday', detail: 'Safer' }],
          recommended: 1
        }
      ]
    }),
    'Ship the share dialog'
  ),
  several: asked(
    13,
    ask({
      questions: [
        {
          prompt: 'Which release channel?',
          options: [{ label: 'Beta' }, { label: 'Stable' }],
          recommended: 0
        },
        { prompt: 'Tag the release now?', options: [] },
        {
          prompt: 'Which platforms?',
          options: [{ label: 'macOS' }, { label: 'Windows' }, { label: 'Linux' }],
          multi: true
        }
      ]
    }),
    'Cut the 1.4 release'
  ),
  noOptions: asked(
    14,
    ask({ questions: [{ prompt: 'Rename the settings page to Preferences?', options: [] }] }),
    'Settings copy pass'
  ),
  severalNoOptions: asked(
    17,
    ask({
      questions: [{ prompt: 'Which regions should get it first?', options: [], multi: true }]
    }),
    'Staged rollout'
  ),
  // Context first, the question on its last line.
  prose: asked(
    15,
    {
      text: 'The import found 40 duplicate contacts.\n\nShould I merge them into one list or keep them separate?'
    },
    'Clean up contacts'
  ),
  bare: (() => {
    const { item, events } = asked(16, { text: '' }, 'Weekly report')
    return { item: { ...item, question: null }, events: events.slice(1) }
  })()
}

function read(item: BotItem, events: BotItemEvent[]): BotItemViewRead {
  return {
    item,
    events,
    eventsRead: true,
    hasEarlier: false,
    failed: false,
    deleted: false,
    loadEarlier: () => {},
    retry: () => {}
  }
}

function Card({ id, place }: { id: string; place: 'chat' | 'list' }): React.JSX.Element {
  const { item, events } = CASES[id]!
  return (
    <BotItemNeedsYouAnswers
      bot={fixtureCos}
      item={item}
      view={read(item, events)}
      place={place}
      openItem={() => {}}
    />
  )
}

function Chat(): React.JSX.Element {
  return (
    <div className="native-chat-appearance flex flex-col gap-4 p-4">
      {Object.keys(CASES).map((id) => (
        <Card key={id} id={id} place="chat" />
      ))}
    </div>
  )
}

function List(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2 bg-sidebar py-2">
      {Object.keys(CASES).map((id) => (
        <div key={id}>
          <p className="px-2 pl-8 text-[13px] leading-5 text-foreground">{CASES[id]!.item.title}</p>
          <Card id={id} place="list" />
        </div>
      ))}
    </div>
  )
}

export const inChat = defineFixture({
  width: 480,
  setup: () => stubBots([fixtureCos]),
  render: () => <Chat />
})

export const inList = defineFixture({
  width: 360,
  setup: () => stubBots([fixtureCos]),
  render: () => <List />
})

// Keyboard: Tab reaches the first reply, its focus ring visible (the chat's at full strength).
export const focused = defineFixture({
  width: 360,
  setup: () => stubBots([fixtureCos]),
  render: () => (
    <div className="bg-sidebar py-2">
      <Card id="prose" place="list" />
    </div>
  ),
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('button')?.focus()
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
})

export const focusedInChat = defineFixture({
  width: 480,
  setup: () => stubBots([fixtureCos]),
  render: () => (
    <div className="native-chat-appearance p-4">
      <Card id="bare" place="chat" />
    </div>
  ),
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('button')?.focus()
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
})
