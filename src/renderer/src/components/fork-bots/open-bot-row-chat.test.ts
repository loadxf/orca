import { beforeEach, expect, it, vi } from 'vitest'
import { makeTestBot } from '../../../../shared/bots/bot.test-fixture'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'

const mocks = vi.hoisted(() => ({ callBotRpc: vi.fn(), openBotChat: vi.fn() }))
vi.mock('@/lib/bot-hosts', () => ({ callBotRpc: mocks.callBotRpc }))
vi.mock('@/lib/bot-catalog', () => ({ openBotChat: mocks.openBotChat }))
vi.mock('../bots/bot-session-open', () => ({ startAndOpenBotChat: vi.fn() }))
vi.mock('../bots/bot-presentation', () => ({ botErrorMessage: String }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

import { botRowChatSessionId } from './open-bot-row-chat'

const bot = makeTestBot()
const refusal = (code: string, message: string) =>
  new RuntimeRpcCallError({ id: '1', ok: false, error: { code, message } })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.openBotChat.mockResolvedValue('home-chat')
})

it('lands on Home where the bot’s host is too old to list its chats, and says any other refusal', async () => {
  mocks.callBotRpc.mockRejectedValueOnce(refusal('method_not_found', 'unknown'))
  await expect(botRowChatSessionId(bot)).resolves.toBe('home-chat')
  mocks.callBotRpc.mockRejectedValueOnce(refusal('forbidden', 'not yours'))
  await expect(botRowChatSessionId(bot)).rejects.toThrow('not yours')
  expect(mocks.openBotChat).toHaveBeenCalledOnce()
})
