// Plan section 15: a bot with restricted sharing cannot start an agent that cannot be fenced.
import { describe, expect, it } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import {
  assertForkFenceableStart,
  assertForkSwitchFenceable,
  FORK_AGENT_NOT_FENCEABLE,
  forkBotSharingRestricted,
  type ForkAgentStart
} from './fork-fenceable-agents'
import { MEMORY_SHARING_KIND, setBotMemoryAgents } from './fork-memory-sharing'

const CLAUDE_CHAT: ForkAgentStart = { agent: 'claude', mode: 'structured', remote: false }

describe('agents a restricted bot may start', () => {
  it('refuses every start but a Claude Code chat here, and only for a restricted bot', () => {
    const store = ForkStore.inMemory()
    expect(forkBotSharingRestricted(store, 'bot-a')).toBe(false)
    for (const mode of ['none', 'chosen', 'project']) {
      store.write(MEMORY_SHARING_KIND, 'bot-a', { mode, bots: [], projects: [] })
      expect(forkBotSharingRestricted(store, 'bot-a')).toBe(true)
    }
    const restricted = forkBotSharingRestricted(store, 'bot-a')
    const refused: ForkAgentStart[] = [
      { ...CLAUDE_CHAT, agent: 'codex' },
      { ...CLAUDE_CHAT, agent: 'opencode' },
      { ...CLAUDE_CHAT, agent: undefined },
      { ...CLAUDE_CHAT, mode: 'terminal' },
      { ...CLAUDE_CHAT, remote: true }
    ]
    for (const start of refused) {
      expect(() => assertForkFenceableStart(restricted, start)).toThrow(FORK_AGENT_NOT_FENCEABLE)
      expect(() => assertForkFenceableStart(false, start)).not.toThrow()
    }
    expect(() => assertForkFenceableStart(restricted, CLAUDE_CHAT)).not.toThrow()
  })
})

describe('continuing a chat on another model (plan 5.7)', () => {
  it("keeps a restricted bot's chats and agents on Claude Code, and nobody else's", () => {
    const store = ForkStore.inMemory()
    const own = { botId: 'bot-a', agent: false }
    const agent = { botId: 'bot-a', agent: true }
    for (const owner of [own, agent, null]) {
      expect(() => assertForkSwitchFenceable(store, owner, 'codex')).not.toThrow()
    }
    // Not sharing with its agents restricts what its agents run on, not its own chats.
    const bots = { getBots: () => [{ id: 'bot-a' }] }
    setBotMemoryAgents(store, bots, { kind: 'owner' }, { botId: 'bot-a', on: false })
    expect(() => assertForkSwitchFenceable(store, agent, 'codex')).toThrow(FORK_AGENT_NOT_FENCEABLE)
    expect(() => assertForkSwitchFenceable(store, own, 'codex')).not.toThrow()
    store.write(MEMORY_SHARING_KIND, 'bot-a', { mode: 'chosen', bots: [], projects: [] })
    for (const owner of [own, agent]) {
      expect(() => assertForkSwitchFenceable(store, owner, 'codex')).toThrow(
        FORK_AGENT_NOT_FENCEABLE
      )
      expect(() => assertForkSwitchFenceable(store, owner, 'antigravity')).toThrow(
        FORK_AGENT_NOT_FENCEABLE
      )
      expect(() => assertForkSwitchFenceable(store, owner, 'claude')).not.toThrow()
    }
    expect(() => assertForkSwitchFenceable(store, null, 'codex')).not.toThrow()
  })
})
