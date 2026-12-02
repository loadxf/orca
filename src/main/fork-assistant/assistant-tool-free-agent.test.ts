// Plan 13: an outside chat of the assistant starts on the agent chosen for its tool-free parts; a
// chat of yours, and other bots, keep theirs.
import { describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import type { Bot } from '../../shared/bot-types'
import { markAssistant } from './assistant-mark'
import { writeToolFreeAgent } from './assistant-tool-free-agent'
import { onToolFreeAgent } from './assistant-chat-kind'

const store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the swap reads only id and agent.
const bot = (id: string) => ({ id, agent: 'claude' }) as unknown as Bot

describe('the tool-free agent', () => {
  it('starts the assistant’s outside chats on it, and nothing else', () => {
    markAssistant(store, 'assistant')
    writeToolFreeAgent('codex', store)
    expect(onToolFreeAgent(bot('assistant'), undefined).agent).toBe('codex')
    expect(onToolFreeAgent(bot('assistant'), true).agent).toBe('claude')
    expect(onToolFreeAgent(bot('builder'), undefined).agent).toBe('claude')
    writeToolFreeAgent(null, store)
    expect(onToolFreeAgent(bot('assistant'), undefined).agent).toBe('claude')
  })
})
