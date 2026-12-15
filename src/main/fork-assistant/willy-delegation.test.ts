import { expect, it } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import { WillyDelegationLedger, willyGrantAction } from './willy-delegation'
import { WILLY_BOT_ID } from './willy-owner-identity'

const TARGET = '606cc4ec-46bc-43ce-ab4b-270ad364d11a'

it('refuses both issuing and matching a delegated draft for Willy’s SOUL', () => {
  const ledger = new WillyDelegationLedger(ForkStore.inMemory())
  const recipient = {
    kind: 'handoff',
    botId: TARGET,
    messageId: 'handoff',
    sessionId: 'chat'
  } as const
  const forbidden = { action: 'bot.soul', botId: WILLY_BOT_ID } as const
  expect(() => ledger.create('request', recipient, 'Update a SOUL', [forbidden])).toThrow(
    /Willy’s SOUL/
  )
  const grant = ledger.create('request', recipient, 'Draft another SOUL', [
    { ...forbidden, botId: TARGET }
  ])
  ledger.attach(grant, recipient.sessionId, () => true)
  ledger.bind(grant, recipient.sessionId, 'operation')
  const actor = { botId: TARGET, sessionId: recipient.sessionId, agent: false }
  expect(
    willyGrantAction(grant, actor, 'bots.fork.proposeSoul', { botId: WILLY_BOT_ID })
  ).toBeUndefined()
  expect(
    willyGrantAction({ ...grant, scope: [forbidden] }, actor, 'bots.fork.proposeSoul', {
      botId: WILLY_BOT_ID
    })
  ).toBeUndefined()
})

it('binds one recipient and input, refuses an unrelated action, and spends each action once', () => {
  const ledger = new WillyDelegationLedger(ForkStore.inMemory())
  const recipient = {
    kind: 'handoff',
    botId: 'foreman',
    messageId: 'msg-original',
    sessionId: 'receiving-chat'
  } as const
  const grant = ledger.create('root-request', recipient, 'Update the target model', [
    { botId: TARGET, action: 'bot.launch' }
  ])
  const actor = { botId: 'foreman', sessionId: 'receiving-chat', agent: false }
  expect(ledger.attach(grant, 'another-chat', () => true)).toBe(false)
  expect(ledger.attach(grant, actor.sessionId, () => true)).toBe(true)
  expect(ledger.forRecipient('handoff', 'msg-other')).toBeUndefined()
  expect(ledger.attach(grant, 'another-chat', () => true)).toBe(false)
  expect(ledger.bind(grant, 'another-chat', 'op-first')).toBe(false)
  expect(ledger.bind(grant, actor.sessionId, 'op-first')).toBe(true)
  expect(ledger.bind(grant, actor.sessionId, 'op-replay')).toBe(false)
  ledger.releaseRefusedHandoff(grant, actor.sessionId, 'op-unrelated')
  expect(ledger.bind(grant, actor.sessionId, 'op-replay')).toBe(false)
  ledger.releaseRefusedHandoff(grant, actor.sessionId, 'op-first')
  expect(ledger.bind(grant, actor.sessionId, 'op-second')).toBe(true)
  const params = { botId: TARGET, updates: {}, launchSelection: { effort: 'high' } }
  const action = willyGrantAction(grant, actor, 'bots.update', params)
  expect(action).toBeDefined()
  expect(
    willyGrantAction(grant, { ...actor, botId: 'coder' }, 'bots.update', params)
  ).toBeUndefined()
  expect(
    willyGrantAction(grant, actor, 'bots.update', { ...params, botId: actor.botId })
  ).toBeUndefined()
  expect(willyGrantAction(grant, actor, 'orchestration.workerStart', params)).toBeUndefined()
  expect(willyGrantAction(grant, actor, 'bots.fork.proposeSoul', params)).toBeUndefined()
  expect(ledger.consume(grant, action!)).toBe(true)
  ledger.releaseRefusedHandoff(grant, actor.sessionId, 'op-second')
  expect(ledger.bind(grant, actor.sessionId, 'op-replay')).toBe(false)
  expect(ledger.consume(grant, action!)).toBe(false)
})

it('does not revive grants after expiry, settlement, individual revocation or re-enabling delegation', async () => {
  let now = 100
  const store = ForkStore.inMemory()
  const ledger = new WillyDelegationLedger(store, () => now)
  const create = (id: string) =>
    ledger.create('root-request', { kind: 'worker', dispatchId: id, taskId: 'task' }, 'Task spec', [
      { botId: TARGET, action: 'bot.soul' }
    ])
  const expired = create('expired')
  now += 31 * 60_000
  expect(ledger.current(expired)).toBe(false)
  let active = true
  const settled = create('settled')
  expect(ledger.attach(settled, 'worker-session', () => active)).toBe(true)
  active = false
  expect(ledger.current(settled)).toBe(false)
  const revoked = create('revoked')
  expect(ledger.revoke(revoked.id)).toBe(true)
  expect(ledger.current(revoked)).toBe(false)
  const stopped = create('stopped')
  await ledger.setEnabled(false)
  expect(() => create('denied')).toThrow(/delegation is off/)
  expect(new WillyDelegationLedger(store).enabled()).toBe(false)
  await ledger.setEnabled(true)
  expect(ledger.current(stopped)).toBe(false)
  expect(ledger.forRecipient('worker', 'stopped')).toBeUndefined()
})
