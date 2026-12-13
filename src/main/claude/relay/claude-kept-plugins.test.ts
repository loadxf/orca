import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  agentSessionConversationView,
  type AgentSessionConversationView
} from '../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { testOrcaSessionId } from '../../../shared/agent-session/identity/orca-session-address-test-fixture'
import type { DaemonClient } from '../../daemon/transport/client/daemon-client'
import type { ProviderRelayAttachResult } from '../../daemon/protocol/daemon-provider-relay-protocol'
import { EMPTY_RELAY_ATTACH } from '../../provider-relay/fake-provider-relay-channel.test-fixture'
import { installProviderRelayRoute } from '../../provider-relay/app-provider-relays'
import type { RelayedProviderChild } from '../../provider-relay/relayed-provider-child'
import { createClaudeCodeProcessSpawn } from '../child-process/claude-agent-sdk-process-spawn'
import {
  claudeKeptLaunchOutgrown,
  claudeKeptPluginsOutgrown,
  claudeRelayKeepFor
} from './claude-relay-kept-mode'
import { ForkStore } from '../../fork-store/fork-store'
import type * as ForkStoreModule from '../../fork-store/fork-store'
import { installForkSessionBots } from '../../fork-bots/fork-session-bot'
import {
  forkClaudePluginsKey,
  setBotClaudePlugin,
  withForkClaudePlugins
} from '../../fork-bots/fork-bot-plugins'

let store = ForkStore.inMemory()
vi.mock('../../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store,
  getActiveForkStoreFor: () => store
}))

const BOT_CHAT = testOrcaSessionId('bot-plugins-kept-chat')

function setupBot() {
  const base = agentSessionRecordFixture(
    agentSessionLeaseFixture({ sessionId: BOT_CHAT, runtimeKind: 'native' })
  )
  const record: AgentSessionConversationView = agentSessionConversationView({
    ...base,
    location: { ...base.location, workspaceId: 'folder:ws-bot-a' }
  })
  installForkSessionBots({
    bots: () => [{ id: 'bot-a', name: 'Bot A', folderWorkspaceId: 'ws-bot-a' }],
    db: () => null,
    records: () => ({
      getRecord: (id) => (id === BOT_CHAT ? record : null),
      listRecords: () => [record]
    })
  })
}

async function captureSpawnNote(
  options: Parameters<typeof createClaudeCodeProcessSpawn>[2]
): Promise<string | undefined> {
  let capturedNote: string | undefined
  const client = {
    getDaemonIdentity: () => ({
      providerRelay: true,
      providerRelayKeep: true,
      pid: 1,
      launchNonce: 'daemon-plugins'
    }),
    ensureConnectedWithin: async () => {},
    onEvent: () => () => {},
    onDisconnected: () => () => {},
    request: async (type: string, payload: Record<string, unknown>) => {
      if (type === 'relayList') {
        return { relays: [] }
      }
      if (type === 'relaySpawn') {
        const keep =
          typeof payload.keep === 'object' && payload.keep !== null
            ? Object.getOwnPropertyDescriptor(payload.keep, 'note')?.value
            : undefined
        capturedNote = typeof keep === 'string' ? keep : undefined
        const attach: ProviderRelayAttachResult = {
          ...EMPTY_RELAY_ATTACH,
          ...(capturedNote !== undefined ? { launchNote: capturedNote } : {})
        }
        return {
          relay: {
            relayId: 'relay-1',
            chatKey: String(payload.chatKey ?? 'c'),
            agent: 'claude',
            pid: 9001,
            spawnedAtMs: 1,
            attached: true,
            exit: null,
            nextSeq: 1,
            ackedSeq: 0,
            pendingCount: 0
          },
          attach
        }
      }
      return {}
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test daemon client implements only relaySpawn and relayList.
  const typedClient = client as unknown as DaemonClient
  installProviderRelayRoute({
    all: async () => [typedClient],
    current: async () => typedClient,
    idleStopMs: () => null,
    appVersion: '0.0.0-test'
  })
  const spawner = createClaudeCodeProcessSpawn(undefined, process.platform, options)
  spawner.spawn({
    command: 'claude',
    args: ['--output-format', 'stream-json'],
    cwd: '/work',
    env: {},
    signal: new AbortController().signal
  })
  await spawner.bound
  return capturedNote
}

function fakeKeptChild(launchNote: string | undefined): RelayedProviderChild {
  const emitter = new EventEmitter()
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: claudeKeptLaunchOutgrown inspects only attachResult.launchNote and replayAcked.
  return Object.assign(emitter, {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    attachResult: launchNote !== undefined ? { launchNote } : {},
    replayAcked: () => true
  }) as unknown as RelayedProviderChild
}

describe('kept Claude agent bot enabledPlugins invalidation', () => {
  const host = { getBots: () => [{ id: 'bot-a' }] }

  beforeEach(() => {
    store = ForkStore.inMemory()
    setupBot()
  })

  afterEach(() => {
    installProviderRelayRoute(null)
  })

  it('keys bot enabledPlugins in the daemon relay keep note and retires kept agents after a plugin toggle', async () => {
    setBotClaudePlugin(
      store,
      host,
      { kind: 'owner' },
      { botId: 'bot-a', plugin: 'alpha@mkt', on: true }
    )
    const initialOptions = withForkClaudePlugins(BOT_CHAT, { mcpServers: undefined, settings: {} })
    const initialNote = await captureSpawnNote({
      pathToClaudeCodeExecutable: 'claude',
      relayChatKey: BOT_CHAT,
      options: initialOptions
    })
    expect(initialNote).toMatch(/\bplugins=[0-9a-f]{16}\b/)

    // Unchanged plugin selection keeps the existing process.
    const unchangedCheck = await claudeKeptLaunchOutgrown(
      fakeKeptChild(initialNote),
      initialOptions
    )
    expect(await unchangedCheck(false, async () => false)).toBeUndefined()

    // Owner toggles the plugin off and restarts Orca: kept agent is outgrown.
    setBotClaudePlugin(
      store,
      host,
      { kind: 'owner' },
      { botId: 'bot-a', plugin: 'alpha@mkt', on: false }
    )
    const disabledOptions = withForkClaudePlugins(BOT_CHAT, { mcpServers: undefined, settings: {} })
    const disabledCheck = await claudeKeptLaunchOutgrown(
      fakeKeptChild(initialNote),
      disabledOptions
    )
    expect(await disabledCheck(false, async () => false)).toBe(true)

    // Owner returns plugin to account default (no per-bot overrides): still outgrown.
    setBotClaudePlugin(
      store,
      host,
      { kind: 'owner' },
      { botId: 'bot-a', plugin: 'alpha@mkt', on: null }
    )
    const defaultOptions = withForkClaudePlugins(BOT_CHAT, { mcpServers: undefined, settings: {} })
    const defaultCheck = await claudeKeptLaunchOutgrown(fakeKeptChild(initialNote), defaultOptions)
    expect(await defaultCheck(false, async () => false)).toBe(true)
  })

  it('produces order-independent plugin keys and handles legacy notes without a plugins key', async () => {
    expect(forkClaudePluginsKey(undefined)).toBe('none')
    expect(forkClaudePluginsKey({ settings: '/path/to/settings.json' })).toBe('none')
    expect(forkClaudePluginsKey({ settings: { enabledPlugins: { bad: 'yes' } } })).toBe('none')

    const keyAB = forkClaudePluginsKey({
      settings: { enabledPlugins: { 'alpha@mkt': true, 'beta@mkt': false } }
    })
    const keyBA = forkClaudePluginsKey({
      settings: { enabledPlugins: { 'beta@mkt': false, 'alpha@mkt': true } }
    })
    expect(keyAB).toMatch(/^[0-9a-f]{16}$/)
    expect(keyBA).toBe(keyAB)

    // Legacy keep note (no plugins= word): kept when no bot plugin switches are active, outgrown when any are set.
    const legacyNote = claudeRelayKeepFor([], 'none', 'none').note
    expect(claudeKeptPluginsOutgrown(fakeKeptChild(legacyNote), 'none')).toBe(false)
    expect(claudeKeptPluginsOutgrown(fakeKeptChild(legacyNote), keyAB)).toBe(true)

    const legacyNoPlugins = await claudeKeptLaunchOutgrown(fakeKeptChild(legacyNote), {})
    expect(await legacyNoPlugins(false, async () => false)).toBeUndefined()

    const legacyWithPlugins = await claudeKeptLaunchOutgrown(fakeKeptChild(legacyNote), {
      settings: { enabledPlugins: { 'alpha@mkt': false } }
    })
    expect(await legacyWithPlugins(false, async () => false)).toBe(true)

    // Pre-restart launch with plugins=none outgrows once a bot plugin switch is later added.
    const noneNote = claudeRelayKeepFor([], 'none', 'none', 'none').note
    const addedSwitch = await claudeKeptLaunchOutgrown(fakeKeptChild(noneNote), {
      settings: { enabledPlugins: { 'alpha@mkt': false } }
    })
    expect(await addedSwitch(false, async () => false)).toBe(true)
  })
})
