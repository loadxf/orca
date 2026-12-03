// Plan 5.1: a call aimed at another bot asks, however it names that bot; one at the assistant itself,
// named or by its own chat, does not.
import { describe, expect, it, vi } from 'vitest'
import { LOCAL_CLI_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { kindRule } from './assistant-ask-kinds'
import { namesHome } from './assistant-read-guard'

vi.mock('./assistant-mark', () => ({ assistantBotId: () => 'assistant' }))
vi.mock('../fork-bots/fork-session-bot', () => ({
  forkBotOfSession: (sessionId: string) =>
    sessionId === 'its-chat'
      ? { botId: 'assistant', agent: false, name: 'Assistant' }
      : sessionId === 'builder-chat'
        ? { botId: 'builder', agent: false, name: 'Builder' }
        : null
}))
vi.mock('../bots/bot-home', () => ({
  botHomeFolder: (bot: { folder: string }) => `/bots/${bot.folder}`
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

  it('acts on the chat it names by session, whoever calls', async () => {
    const switchChat = (sessionId: string) =>
      applies('bots.fork.continueWithModel', { sessionId, callerSessionId: 'its-chat' })
    expect(await switchChat('its-chat')).toBe(false)
    expect(await switchChat('builder-chat')).toBe(true)
    expect(await switchChat('owners-own-chat')).toBe(true)
  })
})

describe('a file write into another bot’s home', () => {
  it('asks as a change of reach, never always-allowed, when it lands on what sets the bot’s tools', () => {
    const bots = { list: () => [{ id: 'builder', folder: 'builder', folderWorkspaceId: 'ws-b' }] }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the rule reads only bots.list.
    const context = { caller: LOCAL_CLI_RPC_CALLER, runtime: { bots } as never }
    const kind = (params: unknown) => kindRule('files.write')?.kind?.(params, context)
    expect(kind({ worktree: 'id:ws-b', relativePath: '.claude/settings.json' })).toBe('bot-reach')
    expect(kind({ worktree: 'id:ws-b', relativePath: 'notes/../bot.json' })).toBe('bot-reach')
    expect(kind({ worktree: 'path:/bots/builder/.orca' })).toBe('bot-reach')
    expect(kind({ worktree: 'id:ws-b', relativePath: 'notes/today.md' })).toBeUndefined()
  })

  it('reads a raw Windows path whole, drive letter included', () => {
    const home = { folderWorkspaceId: 'ws-b', folder: 'C:/bots/builder' }
    expect(namesHome('C:/bots/builder/memory', home)).toBe(true)
    expect(namesHome('path:C:/bots/builder', home)).toBe(true)
    expect(namesHome('D:/bots/builder', home)).toBe(false)
  })
})
