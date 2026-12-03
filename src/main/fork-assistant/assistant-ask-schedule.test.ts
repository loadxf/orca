// Plan 5.1: a schedule that runs another bot asks, however the call names that bot.
import { describe, expect, it, vi } from 'vitest'
import { kindRule } from './assistant-ask-kinds'

vi.mock('./assistant-mark', () => ({ assistantBotId: () => 'assistant' }))

const runtime = { showAutomation: () => ({ bot: { botId: 'assistant' } }) }
const applies = async (method: string, params: unknown) =>
  kindRule(method)?.applies?.(params, { caller: {} as never, runtime: runtime as never })

describe('a schedule naming another bot', () => {
  it('asks even when the assistant names itself too, or retargets its own schedule', async () => {
    expect(
      await applies('automation.create', { botId: 'assistant', bot: { botId: 'builder' } })
    ).toBe(true)
    expect(
      await applies('automation.update', { id: 'mine', updates: { bot: { botId: 'builder' } } })
    ).toBe(true)
    expect(await applies('automation.create', { bot: { botId: 'assistant' } })).toBe(false)
    expect(await applies('automation.update', { id: 'mine', updates: { name: 'x' } })).toBe(false)
  })
})
