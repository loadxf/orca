// Plan 13: an outside chat of the assistant has no tools. The kind is set when the chat is made and
// never changes; a chat with no kind recorded counts as outside.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { botStructuredSessionWiring } from '../bots/bot-structured-session-wiring'
import { toolFreeSession } from '../bots/bot-look-around-policy'
import { markAssistant } from './assistant-mark'
import {
  OUTSIDE_CHAT_REFUSAL,
  assertNotFromOutsideChat,
  recordAssistantChatKind
} from './assistant-chat-kind'

let store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))
// Whose chat a session is: the assistant's chats, its worker, and another bot's chat.
vi.mock('../fork-bots/fork-session-bot', () => ({
  forkBotOfSession: (sessionId: string) =>
    sessionId === 'worker'
      ? { botId: 'assistant', agent: true, name: 'Assistant' }
      : sessionId === 'builder-chat'
        ? { botId: 'builder', agent: false, name: 'Builder' }
        : { botId: 'assistant', agent: false, name: 'Assistant' }
}))

function wiring() {
  const none = () => null
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: readOnlySession reads only lookAround.
  return botStructuredSessionWiring({
    lookAround: { botOfLook: none, botOfTidyUp: none, lookTurnIsQuiet: () => false },
    bots: { memory: {}, endFirstRun: async () => {} },
    store: () => ({ getBots: () => [{ id: 'assistant', chatSessionId: 'home-chat' }] }),
    turnReplied: () => {}
  } as unknown as Parameters<typeof botStructuredSessionWiring>[0])
}

describe('the assistant’s chats by kind', () => {
  beforeEach(() => {
    store = ForkStore.inMemory()
    markAssistant(store, 'assistant')
  })

  it('launches an outside chat, or one with no kind, with no tools, and a chat of yours with them', () => {
    recordAssistantChatKind('yours-chat', 'assistant', 'yours')
    recordAssistantChatKind('outside-chat', 'assistant', 'outside')
    const { readOnlySession } = wiring()
    expect(readOnlySession('outside-chat')).toBe('reply-only')
    expect(readOnlySession('never-recorded')).toBe('reply-only')
    expect(toolFreeSession(readOnlySession('outside-chat'))).toBe(true)
    expect(readOnlySession('yours-chat')).toBeNull()
    // Its ongoing chat is the owner's whatever was recorded, even nothing.
    expect(readOnlySession('home-chat')).toBeNull()
    // Its workers and other bots' chats are not its chats.
    expect(readOnlySession('worker')).toBeNull()
    expect(readOnlySession('builder-chat')).toBeNull()
  })

  it('never changes a chat’s kind once made', () => {
    recordAssistantChatKind('chat', 'assistant', 'outside')
    recordAssistantChatKind('chat', 'assistant', 'yours')
    expect(wiring().readOnlySession('chat')).toBe('reply-only')
  })

  it('refuses an orca call made from an outside chat', () => {
    recordAssistantChatKind('outside-chat', 'assistant', 'outside')
    recordAssistantChatKind('yours-chat', 'assistant', 'yours')
    const isHome = (id: string) => id === 'home-chat'
    expect(() => assertNotFromOutsideChat(['outside-chat'], isHome)).toThrow(OUTSIDE_CHAT_REFUSAL)
    expect(() => assertNotFromOutsideChat(['yours-chat', undefined], isHome)).not.toThrow()
    // Its ongoing chat is the owner's, recorded or not.
    expect(() => assertNotFromOutsideChat(['home-chat'], isHome)).not.toThrow()
  })
})
