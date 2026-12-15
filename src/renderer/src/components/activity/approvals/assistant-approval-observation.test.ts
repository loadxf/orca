import { expect, it, vi } from 'vitest'
import type { AssistantAsk } from '../../../../../shared/fork-assistant/assistant-asks'
import { observeAssistantApprovals } from './assistant-approval-observation'

it('keeps a retired approval out when an older read and a competing click arrive', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const now = Date.UTC(2026, 0, 1)
  vi.setSystemTime(now)
  const ask: AssistantAsk = {
    id: 'ask-1',
    method: 'assistant.outsideReply',
    kind: 'send-outside',
    summary: 'Review a reply',
    params: { text: 'Thanks for the update.' },
    chatSessionId: null,
    fingerprint: 'saved-reply',
    createdAt: now,
    status: 'waiting'
  }
  let notify: () => void = () => {}
  const delayed = Promise.withResolvers<AssistantAsk[]>()
  const approval = Promise.withResolvers<{ ok: true }>()
  let waiting = [ask]
  const listAsks = vi.fn(async () => waiting)
  const approveAsk = vi.fn(() => approval.promise)
  const declineAsk = vi.fn(async () => ({ ok: true as const }))
  const view = observeAssistantApprovals({
    listAsks,
    approveAsk,
    declineAsk,
    onChanged: (listener) => {
      notify = listener
      return () => {}
    }
  })
  try {
    await vi.waitFor(() => expect(view.read()).toEqual([ask]))
    listAsks.mockReturnValueOnce(delayed.promise)
    notify()
    const decision = view.answer(ask, true)
    await expect(view.answer(ask, false)).rejects.toThrow('already being sent')
    await vi.waitFor(() => expect(approveAsk).toHaveBeenCalledWith({ id: 'ask-1' }))
    waiting = []
    notify()
    approval.resolve({ ok: true })
    await decision
    delayed.resolve([ask])
    await delayed.promise
    expect(view.read()).toEqual([])
    await expect(view.answer(ask, true)).rejects.toThrow('no longer waiting')
    expect(approveAsk).toHaveBeenCalledTimes(1)
    expect(declineAsk).not.toHaveBeenCalled()
  } finally {
    view.stop()
    vi.useRealTimers()
  }
})
