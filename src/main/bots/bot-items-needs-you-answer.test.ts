import { afterEach, expect, it } from 'vitest'
import { botItemEventId } from '../../shared/bots/bot-items'
import type { BotItemBotActor, BotItemOwnerActor } from './bot-items-input'
import { BotItemsStore } from './bot-items-store'

const NOW = 1_800_000_000_000
const AGENT: BotItemBotActor = { kind: 'bot', botId: 'agent', chatId: 'chat' }
const OWNER: BotItemOwnerActor = { kind: 'owner' }

const stores: BotItemsStore[] = []
afterEach(() => stores.splice(0).forEach((store) => store.dispose()))

function item() {
  const store = BotItemsStore.open(':memory:')
  stores.push(store)
  const { uid } = store.add(
    {
      ownerBotId: AGENT.botId,
      chatId: AGENT.chatId,
      source: { kind: 'home', title: null },
      title: 'Ship it',
      status: 'working',
      links: []
    },
    AGENT,
    NOW
  )
  const owners = () =>
    store
      .events(uid, 0, 200)
      .filter((event) => event.actor.kind === 'owner' && event.kind === 'commented')
  // An answer from a card: the question or move it names, as each app's pending comment posts it.
  const answer = (text: string, named: number, plain = false) =>
    store.ownerComment(uid, text, OWNER, [], NOW, undefined, named, plain)
  const lastMove = () =>
    store
      .events(uid, 0, 200)
      .findLast((event) => event.kind === 'status' && event.data.to === 'needs_you')!.id
  return { store, uid, owners, answer, lastMove }
}

it('records an answer to a question once: a second device naming it is refused', () => {
  const { store, uid, owners, answer } = item()
  store.set(uid, { status: 'needs_you', comment: 'Merge them or keep them apart?' }, AGENT, NOW)
  const asked = store.get(uid)!.questionEvent!
  answer('Merge', asked)
  expect(() => answer('Keep apart', asked)).toThrow(
    expect.objectContaining({ code: 'item_changed' })
  )
  expect(owners().map((event) => event.data)).toEqual([
    { text: 'Merge', answers: botItemEventId(asked) }
  ])
  expect(store.get(uid)!.status).toBe('working')
})

it('refuses an answer naming a question once the item is closed', () => {
  const { store, uid, owners, answer } = item()
  store.set(uid, { status: 'needs_you', comment: 'Ship on Friday?' }, AGENT, NOW)
  const asked = store.get(uid)!.questionEvent!
  store.set(uid, { status: 'done', note: 'Shipped' }, AGENT, NOW)
  expect(() => answer('Yes', asked)).toThrow(expect.objectContaining({ code: 'item_changed' }))
  expect(owners()).toEqual([])
})

it('answers a Needs you that asks nothing by its move, once, and never a question asked since', () => {
  const { store, uid, owners, answer, lastMove } = item()
  store.set(uid, { status: 'needs_you' }, AGENT, NOW)
  const move = lastMove()
  answer('Go ahead', move, true)
  expect(store.get(uid)!.status).toBe('working')
  // The other device's card still shows the same move.
  expect(() => answer('Hold off', move, true)).toThrow(
    expect.objectContaining({ code: 'item_changed' })
  )
  // Asked again, then a question lands before a card of the earlier move answers it.
  store.set(uid, { status: 'needs_you' }, AGENT, NOW)
  const second = lastMove()
  store.set(uid, { status: 'needs_you', comment: 'Delete the old branch?' }, AGENT, NOW)
  expect(() => answer('Go ahead', second, true)).toThrow(
    expect.objectContaining({ code: 'item_changed' })
  )
  expect(owners().map((event) => event.data)).toEqual([{ text: 'Go ahead', plain: true }])
  expect(store.get(uid)!.status).toBe('needs_you')
})
