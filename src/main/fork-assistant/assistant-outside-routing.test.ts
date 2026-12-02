// Plan 13: a stranger's message reaches an outside chat of the assistant and never a chat of yours.
import { describe, expect, it } from 'vitest'
import { connectorChatForAssistant, isAssistantChatWithTools } from './assistant-outside-routing'

const OWNERS: Record<string, { botId: string; agent: boolean }> = {
  home: { botId: 'assistant', agent: false },
  yours: { botId: 'assistant', agent: false },
  outside: { botId: 'assistant', agent: false },
  worker: { botId: 'assistant', agent: true },
  builder: { botId: 'builder', agent: false }
}
const KINDS: Record<string, 'yours' | 'outside'> = { yours: 'yours', outside: 'outside' }
const withTools = (id: string) =>
  isAssistantChatWithTools(
    id,
    'assistant',
    (sessionId) => OWNERS[sessionId] ?? null,
    (sessionId) => KINDS[sessionId] ?? null
  )
const chat = (sessionId: string) => ({ worktreeId: 'w', sessionId, agent: 'claude' as const })

async function landsIn(sessionId: string): Promise<string> {
  const routed = await connectorChatForAssistant(
    chat(sessionId),
    { open: async () => chat('new-outside') },
    'assistant',
    withTools
  )
  return routed.sessionId
}

describe('connector messages to the assistant', () => {
  it('never land in its Home chat or a chat of yours, whatever the thread was linked to', async () => {
    expect(await landsIn('home')).toBe('new-outside')
    expect(await landsIn('yours')).toBe('new-outside')
  })

  it('stay in the outside chat the conversation already has, and leave other chats alone', async () => {
    expect(await landsIn('outside')).toBe('outside')
    expect(await landsIn('worker')).toBe('worker')
    expect(await landsIn('builder')).toBe('builder')
  })
})
