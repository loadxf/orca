// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import {
  ASSISTANT_ASK_STALE_MS,
  type AssistantAsk,
  type AssistantAskAnswer,
  type AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import { answerAssistantAsk, useAssistantAsks, type AssistantAskChoice } from './use-assistant-asks'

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
    expect(bot.result.current.inFlight.map(({ ask, choice }) => [ask.id, choice])).toEqual([
      [ask.id, 'approve']
    ])
    expect(chat.result.current.inFlight.map(({ ask }) => ask.id)).toEqual([ask.id])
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
  expect(bot.result.current.inFlight).toEqual([])
  expect(listAsks.mock.calls).toContainEqual([chatScope])
  expect(listAsks.mock.calls).toContainEqual([botScope])
})

function reviewHost(id: string) {
  const botScope = { hostId: 'local', botId: 'bot-a' } as const
  const chatScope = { hostId: 'local', sessionId: 'chat-uncertain' } as const
  const ask: AssistantAsk = {
    id,
    method: 'assistant.outsideReply',
    kind: 'send-outside',
    summary: 'Reply to dispatch',
    params: { text: 'Pickup confirmed.' },
    chatSessionId: chatScope.sessionId,
    origin: { ...botScope, sessionId: chatScope.sessionId },
    fingerprint: 'uncertain-review',
    createdAt: Date.now(),
    status: 'waiting'
  }
  const reads: ReturnType<typeof Promise.withResolvers<AssistantAsk[]>>[] = []
  const actions: (ReturnType<typeof Promise.withResolvers<AssistantAskAnswer>> & {
    choice: AssistantAskChoice
  })[] = []
  const listeners = new Set<() => void>()
  let queueReads = false
  const action = (choice: AssistantAskChoice) => {
    const result = Promise.withResolvers<AssistantAskAnswer>()
    actions.push({ ...result, choice })
    return result.promise
  }
  vi.stubGlobal('api', {
    forkBots: {
      async listAsks() {
        if (!queueReads) {
          return [ask]
        }
        const read = Promise.withResolvers<AssistantAsk[]>()
        reads.push(read)
        return read.promise
      },
      approveAsk: () => action('approve'),
      declineAsk: () => action('decline'),
      markAskChecked: () => action('check'),
      onChanged(listener: () => void) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    }
  })
  const bot = renderHook(() => useAssistantAsks(botScope))
  const chat = renderHook(() => useAssistantAsks(chatScope))
  return {
    ask,
    botScope,
    chatScope,
    bot,
    chat,
    actions,
    reads,
    notify() {
      listeners.forEach((listener) => listener())
    },
    async ready() {
      await waitFor(() => {
        expect(bot.result.current.asks).toEqual([ask])
        expect(chat.result.current.asks).toEqual([ask])
      })
      queueReads = true
    },
    async refresh(rows: AssistantAsk[]) {
      await act(async () => {
        listeners.forEach((listener) => listener())
        reads.splice(0).forEach((read) => read.resolve(rows))
      })
    }
  }
}

const lostChoices = ['approve', 'decline'] as const
const reviewStates = [
  'waiting',
  'decline-only',
  'blocked',
  'running',
  'interrupted',
  'settled'
] as const

it.each(lostChoices.flatMap((choice) => reviewStates.map((state) => ({ choice, state }))))(
  'reconciles a lost $choice response against a fresh $state read',
  async ({ choice, state }) => {
    const host = reviewHost(['ask-lost', choice, state].join('-'))
    const { ask, botScope, chatScope, bot, chat, actions, reads } = host
    const declineOnly = { ...ask, approvalUnavailable: 'Orca cannot verify this draft' }
    const initial = choice === 'decline' && state === 'decline-only' ? declineOnly : ask
    const current: AssistantAsk | undefined = {
      waiting: ask,
      'decline-only': declineOnly,
      blocked: { ...declineOnly, decisionUnavailable: 'An equivalent request is in progress' },
      running: { ...ask, status: 'running' as const },
      interrupted: {
        ...ask,
        status: 'interrupted' as const,
        decisionUnavailable: 'Check destination'
      },
      settled: undefined
    }[state]
    const canDecline = state === 'waiting' || state === 'decline-only'
    const canReview = canDecline || state === 'interrupted'
    const snapshot = current ? [current] : []

    await host.ready()
    await host.refresh([initial])
    let retiredWarning = false
    let decision!: Promise<AssistantAskAnswer>
    act(() => {
      decision = answerAssistantAsk(botScope, initial, choice, () => {
        retiredWarning = true
      })
    })
    const beforeFailure = reads.splice(0)
    expect(beforeFailure).toHaveLength(2)
    await act(async () => {
      actions[0].reject(new Error('Synthetic connection lost'))
      await expect(decision).rejects.toThrow('Synthetic connection lost')
    })
    const [oldBot, newChat] = reads.splice(0)
    await act(async () => {
      beforeFailure.forEach((read) => read.resolve([initial]))
      newChat.reject(new Error('Synthetic read failed'))
      oldBot.resolve([initial])
    })
    expect(bot.result.current).toMatchObject({ asks: [], inFlight: [], unconfirmed: [initial] })
    expect(chat.result.current).toMatchObject({ asks: [], failed: true })
    await host.refresh([{ ...ask, fingerprint: 'wrong-version' }])
    expect(bot.result.current.asks).toEqual([])
    expect(retiredWarning).toBe(false)

    act(() => host.notify())
    const [olderWaiting, latest] = reads.splice(0)
    await act(async () => latest.resolve(snapshot))
    await act(async () => olderWaiting.resolve([ask]))
    if (state !== 'waiting') {
      expect(bot.result.current.asks).toEqual([])
      await expect(answerAssistantAsk(botScope, ask, 'approve')).resolves.toMatchObject({
        ignored: true
      })
      await expect(answerAssistantAsk(chatScope, ask, 'approve')).resolves.toMatchObject({
        ignored: true
      })
    }
    await host.refresh(snapshot)
    const expected = { asks: canReview ? snapshot : [], unconfirmed: canReview ? [] : snapshot }
    expect(bot.result.current).toMatchObject(expected)
    expect(chat.result.current).toMatchObject(expected)
    expect(retiredWarning).toBe(canDecline)
    if (state !== 'waiting') {
      await expect(answerAssistantAsk(botScope, current ?? ask, 'approve')).resolves.toMatchObject({
        ignored: true
      })
    }
    expect(actions.map((action) => action.choice)).toEqual([choice])

    if (!canDecline || !current) {
      await expect(answerAssistantAsk(botScope, current ?? ask, 'decline')).resolves.toMatchObject({
        ignored: true
      })
      expect(actions).toHaveLength(1)
      return
    }

    await expect(
      answerAssistantAsk({ hostId: 'local', botId: 'other' }, current, 'decline')
    ).resolves.toMatchObject({ ignored: true })
    act(() => {
      decision = answerAssistantAsk(chatScope, current, 'decline')
    })
    await expect(answerAssistantAsk(botScope, current, 'decline')).resolves.toMatchObject({
      ignored: true
    })
    expect(actions.map((action) => action.choice)).toEqual([choice, 'decline'])
    await act(async () => {
      actions[1].resolve({ ok: true })
      await decision
      reads.splice(0).forEach((read) => read.resolve(snapshot))
    })
    expect(bot.result.current).toMatchObject({ asks: [], inFlight: [], unconfirmed: [] })
    expect(chat.result.current).toMatchObject({ asks: [], inFlight: [], unconfirmed: [] })
  }
)

it('only restores Mark checked for a confirmed interruption, and drops it after the host settles a lost check', async () => {
  const host = reviewHost('ask-interrupted-check')
  const { ask, botScope, chatScope, bot, chat, actions, reads } = host
  await host.ready()
  let retiredWarning = false
  let decision!: Promise<AssistantAskAnswer>
  act(() => {
    decision = answerAssistantAsk(chatScope, ask, 'approve', () => {
      retiredWarning = true
    })
  })
  await act(async () => {
    actions[0].resolve({ ok: false, message: 'Unknown', outcomeUnknown: true })
    await decision
  })
  await host.refresh([{ ...ask, status: 'running' }])
  expect(bot.result.current.asks).toEqual([])
  expect(chat.result.current.asks).toEqual([])
  const interrupted = {
    ...ask,
    status: 'interrupted' as const,
    decisionUnavailable: 'Check destination'
  }
  await host.refresh([interrupted])
  expect(retiredWarning).toBe(false)
  expect(bot.result.current.asks).toEqual([interrupted])
  expect(chat.result.current.asks).toEqual([interrupted])
  await expect(answerAssistantAsk(botScope, interrupted, 'approve')).resolves.toMatchObject({
    ok: false,
    ignored: true
  })
  act(() => {
    decision = answerAssistantAsk(chatScope, interrupted, 'check')
  })
  expect(retiredWarning).toBe(true)
  const old = reads.splice(0)
  await act(async () => {
    actions[1].reject(new Error('Lost check response'))
    await expect(decision).rejects.toThrow('Lost check response')
    old.forEach((read) => read.resolve([interrupted]))
  })
  expect(bot.result.current.unconfirmed).toEqual([interrupted])
  await expect(answerAssistantAsk(botScope, interrupted, 'check')).resolves.toMatchObject({
    ok: false,
    ignored: true
  })
  await host.refresh([ask])
  expect(chat.result.current.asks).toEqual([])
  await host.refresh([interrupted])
  expect(chat.result.current.asks).toEqual([interrupted])
  expect(actions).toHaveLength(2)
  act(() => {
    decision = answerAssistantAsk(botScope, interrupted, 'check')
  })
  await act(async () => {
    actions[2].reject(new Error('Lost check response'))
    await expect(decision).rejects.toThrow('Lost check response')
  })
  await host.refresh([])
  expect(bot.result.current).toMatchObject({ asks: [], inFlight: [], unconfirmed: [] })
  expect(chat.result.current).toMatchObject({ asks: [], inFlight: [], unconfirmed: [] })
  await expect(answerAssistantAsk(chatScope, interrupted, 'check')).resolves.toMatchObject({
    ok: false,
    ignored: true
  })
  expect(actions).toHaveLength(3)
})

it('retires uncertainty for the exact attempt and keeps concurrent or newer decisions separate', async () => {
  const host = reviewHost('ask-first')
  const { ask, botScope, bot, actions, reads } = host
  const other = { ...ask, id: 'ask-second' }
  const retired: string[] = []
  await host.ready()
  await host.refresh([ask, other])

  await act(async () => {
    const first = answerAssistantAsk(botScope, ask, 'approve', () => retired.push('first'))
    const second = answerAssistantAsk(botScope, other, 'decline', () => retired.push('second'))
    const interruption = { ok: false, message: 'Unknown', outcomeUnknown: true } as const
    actions[0].resolve(interruption)
    actions[1].resolve(interruption)
    await Promise.all([first, second])
  })
  const withheld = { ...other, status: 'running' as const }
  await host.refresh([ask, withheld])
  expect(retired).toEqual(['first'])
  expect(bot.result.current).toMatchObject({ asks: [ask], unconfirmed: [withheld] })

  await act(async () => {
    const retry = answerAssistantAsk(botScope, ask, 'decline', () => retired.push('newer'))
    const beforeFailure = reads.splice(0)
    actions[2].resolve({ ok: false, message: 'Unknown', outcomeUnknown: true })
    await retry
    beforeFailure.forEach((read) => read.resolve([ask, withheld]))
  })
  expect(retired).toEqual(['first'])
  await host.refresh([{ ...ask, status: 'interrupted' }, other])
  expect(retired).toEqual(['first', 'second'])
  expect(actions).toHaveLength(3)
})
