// Plan section 15: a bot with restricted sharing cannot start an agent that cannot be fenced.
import { describe, expect, it } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import {
  assertForkFenceableStart,
  FORK_AGENT_NOT_FENCEABLE,
  forkBotSharingRestricted,
  type ForkAgentStart
} from './fork-fenceable-agents'
import { MEMORY_SHARING_KIND } from './fork-memory-sharing'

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
