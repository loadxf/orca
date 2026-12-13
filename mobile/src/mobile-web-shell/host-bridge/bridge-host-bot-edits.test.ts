import { describe, expect, it } from 'vitest'
import { createBridgePortPair } from '../bridge/test-support/bridge-port-pair-test-harness'
import { createFakeRpcClient } from '../test-support/bridge-host-test-fakes'
import { scopeRpcClientToExecutionHost } from '../../worktree/execution-hosts/execution-host-scoped-rpc-client'
import { botAvatarUpload, botUpdate } from '../../bots/bot-sheet-operations'
import { phoneBotSchema } from '../../bots/host-bots-operations'
import { hostBotsKey } from '../../bots/host-bots-read'
import { newestListedBot, publishHostBots } from '../../bots/host-bot-store'

const SERVER = 'runtime:server-1'
const bot = (avatar: string | null, avatarColor?: string) =>
  phoneBotSchema.parse({
    id: 'bot-willy',
    name: 'Willy',
    folder: 'willy',
    folderWorkspaceId: 'fw-1',
    avatar,
    ...(avatarColor ? { avatarColor } : {}),
    paused: false,
    agent: 'claude',
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null
  })
// Recents' and a group's own copy, read before the edit.
const held = { id: 'bot-willy', name: 'Willy', avatar: 'mascot:F06', avatarColor: null }
const shown = (key: string) => {
  const listed = newestListedBot(key, held)
  return [listed.avatar, listed.avatarColor ?? null]
}

// The native shell's store sees a WebView page's edit only through the bridge: the page here never
// touches it, as the page's own JS world never touches the phone's.
describe('a WebView page editing a relayed server bot', () => {
  it('redraws the native rows of that server on that computer, and no other', async () => {
    const relayed = hostBotsKey('host-a', SERVER)
    const desktop = hostBotsKey('host-a')
    const elsewhere = hostBotsKey('host-b', SERVER)
    for (const key of [relayed, desktop, elsewhere]) {
      publishHostBots(key, { bots: [bot('mascot:F06')], hideBotCreated: false })
    }
    const rpc = createFakeRpcClient()
    const pair = createBridgePortPair({ rpc })
    await pair.flush()
    const page = scopeRpcClientToExecutionHost(pair.client, SERVER)

    const saved = botUpdate.request(page, {
      botId: 'bot-willy',
      updates: { avatar: 'mascot:F16', avatarColor: '#cfe8fa' }
    })
    await pair.flush()
    const update = rpc.requests.find((request) => request.method === 'bots.update')!
    expect(update.args[2]).toMatchObject({ envelope: { executionHost: SERVER } })
    expect(shown(relayed)).toEqual(['mascot:F06', null])
    update.resolve({
      id: 'r1',
      ok: true,
      result: { bot: bot('mascot:F16', '#cfe8fa') },
      _meta: { runtimeId: 'server-1' }
    })
    await pair.flush()
    expect(botUpdate.interpret(await saved).bot.avatar).toBe('mascot:F16')

    expect(shown(relayed)).toEqual(['mascot:F16', '#cfe8fa'])
    expect(shown(desktop)).toEqual(['mascot:F06', null])
    expect(shown(elsewhere)).toEqual(['mascot:F06', null])

    // A refused edit changes nothing; an uploaded photo lands like a mascot.
    const refused = botUpdate.request(page, {
      botId: 'bot-willy',
      updates: { avatar: 'mascot:F01' }
    })
    await pair.flush()
    rpc.requests
      .filter((request) => request.method === 'bots.update')[1]!
      .resolve({ id: 'r2', ok: false, error: { code: 'runtime_error', message: 'nope' } })
    await pair.flush()
    await refused
    expect(shown(relayed)).toEqual(['mascot:F16', '#cfe8fa'])

    const uploaded = botAvatarUpload.request(page, { botId: 'bot-willy', png: 'iVBOR' })
    await pair.flush()
    rpc.requests
      .find((request) => request.method === 'bots.avatar.upload')!
      .resolve({ id: 'r3', ok: true, result: { bot: bot('upload:5e1f0c2a9d3b7e44') } })
    await pair.flush()
    await uploaded
    expect(shown(relayed)).toEqual(['upload:5e1f0c2a9d3b7e44', null])
    expect(shown(elsewhere)).toEqual(['mascot:F06', null])
    pair.host.dispose()
  })
})
