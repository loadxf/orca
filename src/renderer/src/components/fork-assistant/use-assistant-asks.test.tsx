// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import {
  ASSISTANT_ASK_STALE_MS,
  type AssistantAsk,
  type AssistantAskAnswer,
  type AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import { answerAssistantAsk, useAssistantAsks } from './use-assistant-asks'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('drops an expired review across read failure and reconnect', async () => {
  vi.useFakeTimers()
  const scope = { hostId: 'local', botId: 'bot-a' } as const
  const now = Date.now()
  const ask: AssistantAsk = {
    id: 'expiring-ask',
    method: 'assistant.outsideReply',
    kind: 'send-outside',
    summary: 'Review a reply',
    params: { text: 'Thanks for the update.' },
    chatSessionId: 'chat-a',
    origin: { ...scope, sessionId: 'chat-a' },
    fingerprint: 'reviewed-reply',
    createdAt: now,
    status: 'waiting'
  }
  const oldRead = Promise.withResolvers<AssistantAsk[]>()
  const updates = new Set<() => void>()
  let online = true
  let delayed = false
  vi.stubGlobal('api', {
    forkBots: {
      async listAsks() {
        if (!online) {
          throw new Error('Synthetic host read failed')
        }
        if (delayed) {
          return oldRead.promise
        }
        return Date.now() - now < ASSISTANT_ASK_STALE_MS ? [ask] : []
      },
      onChanged(listener: () => void) {
        updates.add(listener)
        return () => updates.delete(listener)
      }
    }
  })
  const consumer = renderHook(() => useAssistantAsks(scope))
  await act(async () => {})
  expect(consumer.result.current.asks).toEqual([ask])
  online = false
  await act(async () => vi.advanceTimersByTimeAsync(ASSISTANT_ASK_STALE_MS + 1))
  expect(consumer.result.current).toMatchObject({ asks: [], failed: true })
  online = true
  delayed = true
  act(() => updates.forEach((listener) => listener()))
  delayed = false
  await act(async () => window.dispatchEvent(new Event('focus')))
  await act(async () => oldRead.resolve([ask]))
  expect(consumer.result.current).toMatchObject({ asks: [], failed: false })
})

it('keeps stale scoped snapshots from reviving a claim and shares the in-flight decision', async () => {
  const botScope = { hostId: 'local', botId: 'bot-a' } as const
  const chatScope = { hostId: 'local', sessionId: 'chat-a' } as const
  const ask: AssistantAsk = {
    id: 'ask-1',
    method: 'assistant.outsideReply',
    kind: 'send-outside',
    summary: 'Review a reply',
    params: { text: 'Thanks for the update.' },
    chatSessionId: chatScope.sessionId,
    origin: { ...botScope, sessionId: chatScope.sessionId },
    fingerprint: 'reviewed-reply',
    createdAt: Date.now(),
    status: 'waiting'
  }
  const updates = new Set<() => void>()
  const oldRead = Promise.withResolvers<AssistantAsk[]>()
  const completion = Promise.withResolvers<{ ok: true }>()
  let waiting = [ask]
  const listAsks = vi.fn(async (_scope: AssistantAskScope) => waiting)
  const approveAsk = vi.fn(() => {
    waiting = []
    updates.forEach((listener) => listener())
    return completion.promise
  })
  const declineAsk = vi.fn()
  vi.stubGlobal('api', {
    forkBots: {
      listAsks,
      approveAsk,
      declineAsk,
      onChanged(listener: () => void) {
        updates.add(listener)
        return () => updates.delete(listener)
      }
    }
  })
  const bot = renderHook(() => useAssistantAsks(botScope))
  const chat = renderHook(() => useAssistantAsks(chatScope))
  await waitFor(() => {
    expect(bot.result.current.asks).toEqual([ask])
    expect(chat.result.current.asks).toEqual([ask])
  })
  listAsks.mockReturnValueOnce(oldRead.promise)
  act(() => updates.forEach((listener) => listener()))
  let decision: Promise<AssistantAskAnswer> | undefined
  act(() => {
    decision = answerAssistantAsk(botScope, ask, 'approve')
  })
  await expect(answerAssistantAsk(chatScope, ask, 'decline')).resolves.toMatchObject({ ok: false })
  await waitFor(() => {
    expect(bot.result.current.asks).toEqual([])
    expect(chat.result.current.asks).toEqual([])
    expect(chat.result.current.busy.has(ask.id)).toBe(true)
  })
  await act(async () => {
    oldRead.resolve([ask])
    completion.resolve({ ok: true })
    await decision
  })
  expect(approveAsk).toHaveBeenCalledExactlyOnceWith({
    id: ask.id,
    scope: botScope,
    version: ask.fingerprint
  })
  expect(declineAsk).not.toHaveBeenCalled()
  expect(chat.result.current.asks).toEqual([])
  expect(bot.result.current.busy.has(ask.id)).toBe(false)
  expect(listAsks.mock.calls).toContainEqual([chatScope])
  expect(listAsks.mock.calls).toContainEqual([botScope])
})
