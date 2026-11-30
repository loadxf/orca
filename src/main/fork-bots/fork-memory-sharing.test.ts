// Plan section 15, memory: a bot never receives memory its settings do not allow; a bot cannot write
// another bot's memory; choosing a bot by name syncs both sides; "no bots" survives a blanket change
// elsewhere; a bot created by a bot starts with no sharing.
import { describe, expect, it } from 'vitest'
import type { ForkCaller } from './fork-caller'
import { FORK_NOT_YOUR_MEMORY, forkMemoryChanger } from './fork-memory-access'

const OWNER: ForkCaller = { kind: 'owner' }
const A_CHAT: ForkCaller = { kind: 'bot', botId: 'bot-a', sessionId: 'chat-a', agent: false }
const A_AGENT: ForkCaller = { kind: 'bot', botId: 'bot-a', sessionId: 'worker-a', agent: true }

describe('memory sharing', () => {
  it('a bot cannot write another bot’s memory; its own change is recorded as its chat', () => {
    for (const caller of [A_CHAT, A_AGENT, { kind: 'unknown' } satisfies ForkCaller]) {
      expect(() => forkMemoryChanger(caller, 'bot-b')).toThrow(FORK_NOT_YOUR_MEMORY)
    }
    expect(() => forkMemoryChanger({ kind: 'unknown' }, 'bot-a')).toThrow(FORK_NOT_YOUR_MEMORY)
    expect(forkMemoryChanger(A_CHAT, 'bot-a')).toEqual({ kind: 'bot', sessionId: 'chat-a' })
    expect(forkMemoryChanger(A_AGENT, 'bot-a')).toEqual({ kind: 'bot', sessionId: 'worker-a' })
    expect(forkMemoryChanger(OWNER, 'bot-b')).toEqual({ kind: 'owner' })
  })
})
