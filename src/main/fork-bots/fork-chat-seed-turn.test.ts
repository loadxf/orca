// A chat continued in a new record gives its agent the earlier conversation once, ahead of the
// owner's first message, and never as a turn of its own: a regression either loses the context or
// sends it with every message.
import { describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import type { AgentJournalMessageItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import type { StructuredAgentSessionTurnContext } from '../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { withChatSeed } from './fork-chat-seed-turn'
import {
  dropChatContinuation,
  readChatContinuation,
  readChatSeed,
  recordChatContinuation,
  recordChatSeed
} from './fork-chat-continuation'

const store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

type Plan = StructuredAgentSessionTurnContext['plan']

const message: AgentJournalMessageItem = {
  kind: 'message',
  role: 'user',
  blocks: [{ type: 'text', text: 'hi' }]
}

describe('a continued chat’s earlier conversation', () => {
  it('rides the first turn ahead of the other context until the agent takes it', async () => {
    recordChatContinuation(store, 'new-chat', 'old-chat', {
      switched: { fromAgent: 'claude', agent: 'codex', model: 'gpt' }
    })
    recordChatSeed(store, 'new-chat', 'EARLIER')
    let given = 0
    const plan: Plan = async () => ({ text: 'RULES', given: () => void (given += 1) })
    const context = withChatSeed({ plan })

    const refused = await context.plan('new-chat', message)
    expect(refused?.text).toBe('EARLIER\n\nRULES')
    // The agent never took that turn: the next one carries it again.
    const taken = await context.plan('new-chat', message)
    expect(taken?.text).toBe('EARLIER\n\nRULES')
    taken?.given({ instructionsRecorded: false })
    expect(given).toBe(1)

    expect((await context.plan('new-chat', message))?.text).toBe('RULES')
    expect(await context.launchUpdate('new-chat')).toBeNull()
    expect(readChatContinuation(store, 'new-chat')).toMatchObject({
      from: 'old-chat',
      switched: { fromAgent: 'claude', agent: 'codex', model: 'gpt' }
    })
  })

  it('rides a first turn that carries no plain message, and goes with a dropped continuation', async () => {
    recordChatContinuation(store, 'cut-chat', 'old-chat', { cut: 'item-7' })
    recordChatSeed(store, 'cut-chat', 'EARLIER')
    const plan: Plan = async () => null
    const context = withChatSeed({ plan })
    const update = await context.launchUpdate('cut-chat')
    expect(update?.text).toBe('EARLIER')
    update?.given({ instructionsRecorded: false })
    expect(readChatSeed(store, 'cut-chat')).toBeNull()

    recordChatSeed(store, 'cut-chat', 'AGAIN')
    dropChatContinuation(store, 'cut-chat')
    expect(readChatContinuation(store, 'cut-chat')).toBeNull()
    expect(readChatSeed(store, 'cut-chat')).toBeNull()
  })
})
