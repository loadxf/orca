import { describe, expect, it } from 'vitest'
import { latestBotChatId, type BotChatTreeChat } from './bot-chat-tree'

function chat(chatId: string, lastActiveAt: number, extra: Partial<BotChatTreeChat> = {}) {
  return {
    chatId,
    title: chatId,
    origin: 'side',
    live: 'idle',
    lastActiveAt,
    unread: false,
    closed: false,
    running: [],
    runningTotal: 0,
    finished: [],
    finishedTotal: 0,
    failedTotal: 0,
    ...extra
  } satisfies BotChatTreeChat
}

describe('latestBotChatId', () => {
  it('opens the most recently active chat, whatever order the list draws them in', () => {
    const chats = [
      chat('home', 100, { origin: 'home', live: 'needs-you' }),
      chat('older', 200),
      chat('newest', 300)
    ]
    expect(latestBotChatId(chats)).toBe('newest')
    expect(latestBotChatId(chats.toReversed())).toBe('newest')
  })

  it('passes over a newer empty placeholder, a closed chat, a terminal run and a group room', () => {
    const chats = [
      chat('real', 100),
      chat('placeholder', 900, { empty: true, tab: true }),
      chat('closed', 800, { closed: true }),
      chat('run', 700, { run: { automationId: 'a', runId: 'r' } }),
      chat('bot-group-member-room-1', 600)
    ]
    expect(latestBotChatId(chats)).toBe('real')
  })

  it('passes over an older host’s unmarked blank tab, yet a newer host’s written chat with no last line wins', () => {
    // An older host lists a blank chat only while its tab is open, with no mark and nothing said.
    const older = [
      chat('real', 100, { preview: 'hi', tab: true }),
      chat('blank', 900, { tab: true })
    ]
    expect(latestBotChatId(older)).toBe('real')
    expect(latestBotChatId([chat('blank', 900, { tab: true })])).toBeNull()
    const newer = [
      chat('real', 100, { empty: false, preview: 'hi' }),
      chat('image-only', 900, { empty: false, tab: true })
    ]
    expect(latestBotChatId(newer)).toBe('image-only')
  })

  it('has none for a bot with no chat history, so its row lands on Home', () => {
    expect(latestBotChatId([])).toBeNull()
    expect(latestBotChatId([chat('', 0, { origin: 'home' })])).toBeNull()
    expect(latestBotChatId([chat('placeholder', 5, { empty: true })])).toBeNull()
  })
})
