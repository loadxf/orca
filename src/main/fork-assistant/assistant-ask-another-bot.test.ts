// Plan 5.1: a call aimed at another bot asks, however it names that bot; one at the assistant itself,
// named or by its own chat, does not.
import { describe, expect, it, vi } from 'vitest'
import { LOCAL_CLI_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { kindRule } from './assistant-ask-kinds'

vi.mock('./assistant-mark', () => ({ assistantBotId: () => 'assistant' }))
vi.mock('../fork-bots/fork-session-bot', () => ({
  forkBotOfSession: (sessionId: string) =>
    sessionId === 'its-chat'
      ? { botId: 'assistant', agent: false, name: 'Assistant' }
      : sessionId === 'builder-chat'
        ? { botId: 'builder', agent: false, name: 'Builder' }
        : null
}))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the schedule rule reads only showAutomation.
const runtime = { showAutomation: () => ({ bot: { botId: 'assistant' } }) } as never
const applies = async (method: string, params: unknown) =>
  kindRule(method)?.applies?.(params, { caller: LOCAL_CLI_RPC_CALLER, runtime })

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

describe('a bot command naming no bot', () => {
  it('acts on the calling chat’s own bot', async () => {
    expect(await applies('bots.memory.forget', { callerSessionId: 'its-chat', fact: 'x' })).toBe(
      false
    )
    expect(
      await applies('bots.memory.forget', { callerSessionId: 'builder-chat', fact: 'x' })
    ).toBe(true)
  })
})
