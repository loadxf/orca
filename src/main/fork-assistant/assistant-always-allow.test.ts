// Plan 13: "always allow" lets its kind through, narrowed as set, and never right after the chat
// read what an outside chat wrote, nor for a bot's agent rules.
import { describe, expect, it } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import { alwaysAllows, taintChat, writeAlwaysAllow } from './assistant-always-allow'

const NOW = 1_800_000_000_000

const call = (over: Partial<Parameters<typeof alwaysAllows>[0]>) => ({
  method: 'google.gmail.send',
  kind: 'send-outside',
  chatSessionId: 'chat',
  botNames: [],
  recipients: ['Dana <dana@example.com>'],
  ...over
})

describe('always allow', () => {
  it('lets a kind through only when on, and only to the people or bots it is narrowed to', () => {
    const store = ForkStore.inMemory()
    expect(alwaysAllows(call({}), store)).toBe(false)
    writeAlwaysAllow(
      {
        'send-outside': { on: true, only: ['dana@example.com'] },
        'change-bot': { on: true, only: ['Builder'] }
      },
      store
    )
    expect(alwaysAllows(call({}), store)).toBe(true)
    expect(alwaysAllows(call({ recipients: ['dana@example.com', 'lee@example.com'] }), store)).toBe(
      false
    )
    expect(
      alwaysAllows(
        call({
          method: 'connector.act',
          recipients: null
        }),
        store
      )
    ).toBe(false)
    expect(
      alwaysAllows(
        call({ method: 'bots.fork.proposeSkill', kind: 'change-bot', botNames: ['Builder'] }),
        store
      )
    ).toBe(true)
    expect(
      alwaysAllows(
        call({ method: 'bots.fork.proposeSkill', kind: 'change-bot', botNames: ['Writer'] }),
        store
      )
    ).toBe(false)
    expect(
      alwaysAllows(
        call({ method: 'bots.fork.setBotAgentRules', kind: 'change-bot', botNames: ['Builder'] }),
        store
      )
    ).toBe(false)
  })

  it('is off in a chat that just read what an outside chat wrote, and never for what a bot can reach', () => {
    const store = ForkStore.inMemory()
    writeAlwaysAllow(
      { 'send-outside': { on: true, only: [] }, 'bot-reach': { on: true, only: [] } },
      store
    )
    taintChat('chat', store, NOW - 1000)
    expect(alwaysAllows(call({}), store, NOW)).toBe(false)
    expect(alwaysAllows(call({ chatSessionId: 'other' }), store, NOW)).toBe(true)
    expect(
      alwaysAllows(
        call({ chatSessionId: 'other', kind: 'bot-reach', method: 'bots.tools.add' }),
        store,
        NOW
      )
    ).toBe(false)
  })
})
