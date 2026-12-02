// Plan 3.3 (A39): the assistant's chats load USER.md with its memory; other bots' chats never do.
import { describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { buildBotPreamble } from '../bots/bot-preamble'
import { markAssistant } from './assistant-mark'

const store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

describe('USER.md', () => {
  it('is in the assistant’s preamble, fenced as notes, and in no other bot’s', () => {
    markAssistant(store, 'assistant')
    const files = { soul: 'Calm.', memory: '- a fact', user: 'Prefers mornings.' }
    const its = buildBotPreamble({ name: 'Assistant', agent: 'claude', id: 'assistant', ...files })
    expect(its).toContain('## USER.md')
    expect(its).toContain('Prefers mornings.')
    const other = buildBotPreamble({ name: 'Builder', agent: 'claude', id: 'builder', ...files })
    expect(other).not.toContain('Prefers mornings.')
  })
})
