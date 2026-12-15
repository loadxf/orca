import { expect, it } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import { WillyDelegationLedger, willyGrantAllows } from './willy-delegation'

const TARGET = '606cc4ec-46bc-43ce-ab4b-270ad364d11a'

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
  const params = { botId: TARGET, launchSelection: { effort: 'high' } }
  expect(willyGrantAllows(grant, actor, 'bots.update', params)).toBe(true)
  expect(willyGrantAllows(grant, { ...actor, botId: 'coder' }, 'bots.update', params)).toBe(false)
  expect(willyGrantAllows(grant, actor, 'bots.update', { ...params, botId: actor.botId })).toBe(
    false
  )
  expect(willyGrantAllows(grant, actor, 'orchestration.workerStart', params)).toBe(false)
  expect(willyGrantAllows(grant, actor, 'bots.fork.proposeSoul', params)).toBe(false)
  expect(ledger.consume(grant, 'bots.update')).toBe(true)
  ledger.releaseRefusedHandoff(grant, actor.sessionId, 'op-second')
  expect(ledger.bind(grant, actor.sessionId, 'op-replay')).toBe(false)
  expect(ledger.consume(grant, 'bots.update')).toBe(false)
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
