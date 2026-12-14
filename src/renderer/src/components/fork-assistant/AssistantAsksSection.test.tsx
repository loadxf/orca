// @vitest-environment happy-dom
// The assistant's Home is where an ask waits for the owner: a seeded ask shows on first mount and on
// reopen, and Approve and Decline each send that ask's id once. Synthetic asks; nothing live is read.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistantAsk } from '../../../../shared/fork-assistant/assistant-asks'
import { AssistantAsksSection } from './AssistantAsksSection'

vi.mock('./use-is-assistant', () => ({ useIsAssistant: () => true }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

const SEEDED: AssistantAsk = {
  id: 'ask-fixture1',
  method: 'bots.fork.proposeSoul',
  kind: 'change-bot',
  summary: 'bots.fork.proposeSoul botId=fixture-bot',
  params: { botId: 'fixture-bot', soul: 'fixture soul' },
  chatSessionId: 'fixture-chat',
  fingerprint: 'fixture',
  createdAt: Date.now(),
  status: 'waiting'
}

const originalApi = window.api
const forkBots = {
  listAsks: vi.fn(),
  onChanged: vi.fn(() => () => undefined),
  approveAsk: vi.fn(),
  declineAsk: vi.fn()
}

beforeEach(() => {
  forkBots.listAsks.mockResolvedValue([SEEDED])
  forkBots.approveAsk.mockResolvedValue({ ok: true })
  forkBots.declineAsk.mockResolvedValue({ ok: true })
  Object.defineProperty(window, 'api', {
    value: { ...originalApi, forkBots },
    configurable: true,
    writable: true
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  Object.defineProperty(window, 'api', { value: originalApi, configurable: true, writable: true })
})

describe('the assistant Home asks section', () => {
  it('shows the same seeded ask on open and on reopen', async () => {
    const first = render(<AssistantAsksSection botId="assistant" />)
    expect(await screen.findByText(SEEDED.summary)).toBeTruthy()
    expect(screen.getByText(SEEDED.id)).toBeTruthy()
    first.unmount()

    render(<AssistantAsksSection botId="assistant" />)
    expect(await screen.findByText(SEEDED.summary)).toBeTruthy()
    expect(screen.getByText(SEEDED.id)).toBeTruthy()
  })

  it('approves the ask by its id, and only that', async () => {
    render(<AssistantAsksSection botId="assistant" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(forkBots.approveAsk).toHaveBeenCalledTimes(1))
    expect(forkBots.approveAsk).toHaveBeenCalledWith({ id: SEEDED.id })
    expect(forkBots.declineAsk).not.toHaveBeenCalled()
  })

  it('declines the ask by its id, and only that', async () => {
    render(<AssistantAsksSection botId="assistant" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }))
    await waitFor(() => expect(forkBots.declineAsk).toHaveBeenCalledTimes(1))
    expect(forkBots.declineAsk).toHaveBeenCalledWith({ id: SEEDED.id })
    expect(forkBots.approveAsk).not.toHaveBeenCalled()
  })
})
