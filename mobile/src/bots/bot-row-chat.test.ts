import { expect, it } from 'vitest'
import { createFakeRpcClient } from '../mobile-web-shell/test-support/bridge-host-test-fakes'
import { askBotRowChat } from './bot-row-chat'

const chat = (chatId: string, lastActiveAt: number, extra: Record<string, unknown> = {}) => ({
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
})

const TREES: Record<string, unknown[]> = {
  // Two real chats and a newer blank one the owner opened with New chat and never wrote in.
  ada: [
    chat('ada-home', 100, { origin: 'home' }),
    chat('ada-side', 300),
    chat('ada-blank', 900, { empty: true, tab: true })
  ],
  bo: [chat('bo-home', 500, { origin: 'home' }), chat('bo-side', 200)],
  // Never ran: the host lists its Home row with no chat yet.
  cy: [chat('', 0, { origin: 'home' })]
}

/** A host answering each bot's chats tree and Home Chat open, as `bots.chatTree` and `bots.chat.open` do. */
function host(options: { chatTree?: 'unavailable' } = {}) {
  const opened: string[] = []
  const client = {
    ...createFakeRpcClient(),
    sendRequest: async (method: string, params?: unknown) => {
      const botId =
        params && typeof params === 'object' && 'botId' in params ? String(params.botId) : ''
      if (method === 'bots.chat.open') {
        opened.push(botId)
        return { id: '1', ok: true as const, result: { sessionId: `${botId}-new-home` } }
      }
      return options.chatTree === 'unavailable'
        ? { id: '1', ok: false as const, error: { code: 'method_not_found', message: 'unknown' } }
        : { id: '1', ok: true as const, result: { chats: TREES[botId], workspaceChats: {} } }
    }
  }
  return { ask: (botId: string) => askBotRowChat(client, botId), opened }
}

it("opens each bot's most recently active chat, never a newer blank one, switching between bots", async () => {
  const { ask, opened } = host()
  expect(await ask('ada')).toBe('ada-side')
  expect(await ask('bo')).toBe('bo-home')
  expect(await ask('ada')).toBe('ada-side')
  expect(opened).toEqual([])
})

it('lands a bot with no chat history on its Home Chat', async () => {
  const { ask, opened } = host()
  expect(await ask('cy')).toBe('cy-new-home')
  expect(opened).toEqual(['cy'])
})

it('lands on Home where the host is too old to list a bot’s chats', async () => {
  const { ask, opened } = host({ chatTree: 'unavailable' })
  expect(await ask('ada')).toBe('ada-new-home')
  expect(opened).toEqual(['ada'])
})
