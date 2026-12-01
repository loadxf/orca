// Plan 13: a bot other than the assistant is refused the assistant's memory and chats on every read,
// and nothing but Orca and the owner starts a chat in its home.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import type { ForkCaller } from '../fork-bots/fork-caller'
import { forkMayReadBot, setBotMemorySharing } from '../fork-bots/fork-memory-sharing'
import type { ForkBotsHost } from '../fork-bots/fork-project-bots'
import { markAssistant } from './assistant-mark'
import { ASSISTANT_HOME_CLOSED, assertAssistantHomeLaunch } from './assistant-home-launch'

const host: ForkBotsHost = {
  getProjects: () => [],
  getProjectHostSetups: () => [],
  getBots: () => [{ id: 'assistant' }, { id: 'builder' }]
}

let store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

const caller = (botId: string, agent = false): ForkCaller => ({
  kind: 'bot',
  botId,
  sessionId: `${botId}-chat`,
  agent
})

describe('the assistant’s memory and chats', () => {
  beforeEach(() => {
    store = ForkStore.inMemory()
    markAssistant(store, 'assistant')
  })

  it('are read by the owner and the assistant alone, whatever its sharing says', () => {
    // The owner sets it to share with every bot; the one-way rule still holds.
    setBotMemorySharing(
      store,
      host,
      { kind: 'owner' },
      { botId: 'assistant', mode: 'all', bots: [], projects: [] }
    )
    const reads = (who: ForkCaller) => forkMayReadBot(store, host, who, 'assistant')
    expect(reads({ kind: 'owner' })).toBe(true)
    expect(reads(caller('assistant'))).toBe(true)
    expect(reads(caller('builder'))).toBe(false)
    expect(reads(caller('builder', true))).toBe(false)
    expect(reads({ kind: 'unknown' })).toBe(false)
    // The assistant still reads a bot that shares with it.
    expect(forkMayReadBot(store, host, caller('assistant'), 'builder')).toBe(true)
  })

  it('come only from chats Orca recorded as the assistant’s, or Orca’s own runs', () => {
    const its = { botId: 'assistant', sessionId: 's', agent: false }
    const builders = { botId: 'builder', sessionId: 's', agent: false }
    expect(() => assertAssistantHomeLaunch({ id: 'assistant' }, its, false)).not.toThrow()
    expect(() => assertAssistantHomeLaunch({ id: 'assistant' }, null, true)).not.toThrow()
    expect(() => assertAssistantHomeLaunch({ id: 'assistant' }, null, false)).toThrow(
      ASSISTANT_HOME_CLOSED
    )
    expect(() => assertAssistantHomeLaunch({ id: 'assistant' }, builders, false)).toThrow(
      ASSISTANT_HOME_CLOSED
    )
    expect(() => assertAssistantHomeLaunch({ id: 'builder' }, null, false)).not.toThrow()
  })
})
