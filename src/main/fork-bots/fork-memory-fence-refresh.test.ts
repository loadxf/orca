import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  agentSessionConversationView,
  type AgentSessionConversationView
} from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import type { DaemonClient } from '../daemon/transport/client/daemon-client'
import type {
  ProviderRelayAttachResult,
  ProviderRelayInfo
} from '../daemon/protocol/daemon-provider-relay-protocol'
import { EMPTY_RELAY_ATTACH } from '../provider-relay/fake-provider-relay-channel.test-fixture'
import { installProviderRelayRoute } from '../provider-relay/app-provider-relays'
import { providerRelayChannel } from '../provider-relay/provider-relay-channel'
import {
  forgetKeptProviderRelay,
  rememberKeptProviderRelay
} from '../provider-relay/provider-relay-launch-inventory'
import { CLAUDE_RELAY_AGENT } from '../claude/relay/claude-relay-markers'
import { claudeRelayKeepFor } from '../claude/relay/claude-relay-kept-mode'
import { acquireClaudeSession } from '../claude/structured/lifecycle/claude-structured-session-acquisition'
import {
  ClaudeAcquisitionRegistry,
  type ClaudeSession
} from '../claude/structured/claude-structured-session-state'
import { CLAUDE_STRUCTURED_BASE_OPTIONS } from '../claude/structured/launch/claude-structured-launch-resolution'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { installForkSessionBots } from './fork-session-bot'
import {
  forkClaudeFenceKey,
  forkFenceRulesForSession,
  installForkFenceHost,
  withForkClaudeFence
} from './fork-memory-fence'
import { FORK_FENCE_STALE, refreshForkClaudeFence } from './fork-memory-fence-refresh'

let store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store,
  getActiveForkStoreFor: () => store
}))

const BOT_A_CHAT = testOrcaSessionId('bot-a-kept-chat')
const PLAIN_CHAT = testOrcaSessionId('plain-nonbot-chat')

type BotEntry = { id: string; name: string; folder: string; folderWorkspaceId: string }

function makeRecord(sessionId: string, workspaceId: string) {
  const base = agentSessionRecordFixture(
    agentSessionLeaseFixture({ sessionId, runtimeKind: 'native' })
  )
  return agentSessionConversationView({
    ...base,
    location: { ...base.location, workspaceId }
  })
}

function setupBots(bots: () => BotEntry[]) {
  const records = new Map<string, AgentSessionConversationView>([
    [BOT_A_CHAT, makeRecord(BOT_A_CHAT, 'folder:ws-a')],
    [PLAIN_CHAT, makeRecord(PLAIN_CHAT, 'folder:ws-plain')]
  ])
  installForkSessionBots({
    bots,
    db: () => null,
    records: () => ({
      getRecord: (id) => records.get(id) ?? null,
      listRecords: () => [...records.values()]
    })
  })
  installForkFenceHost({
    orcaStore: () => ({ getProjects: () => [] }),
    bots
  })
}

async function installKeptDaemonRelay(
  chatKey: string,
  launchNote: string | undefined
): Promise<{ appliedSettings: unknown[]; close: () => void }> {
  const appliedSettings: unknown[] = []
  let eventListener: ((raw: unknown) => void) | null = null
  let seq = 1
  const relayInfo: ProviderRelayInfo = {
    relayId: `relay-${chatKey}`,
    chatKey,
    agent: CLAUDE_RELAY_AGENT,
    pid: 4321,
    spawnedAtMs: 1,
    attached: false,
    exit: null,
    nextSeq: 1,
    ackedSeq: 0,
    pendingCount: 0
  }
  const client = {
    getDaemonIdentity: () => ({
      providerRelay: true,
      providerRelayKeep: true,
      pid: 1,
      launchNonce: 'daemon-1'
    }),
    ensureConnectedWithin: async () => {},
    onEvent: (fn: (raw: unknown) => void) => {
      eventListener = fn
      return () => {
        if (eventListener === fn) {
          eventListener = null
        }
      }
    },
    onDisconnected: () => () => {},
    request: async (type: string, payload: Record<string, unknown>) => {
      if (type === 'relayList') {
        return { relays: [relayInfo] }
      }
      if (type === 'relayAttach') {
        const attach: ProviderRelayAttachResult = {
          ...EMPTY_RELAY_ATTACH,
          ...(launchNote !== undefined ? { launchNote } : {})
        }
        return attach
      }
      if (type === 'relayWrite') {
        const data = typeof payload.data === 'string' ? payload.data : ''
        for (const raw of data.split('\n').filter(Boolean)) {
          const parsed: unknown = JSON.parse(raw)
          if (
            typeof parsed === 'object' &&
            parsed !== null &&
            'type' in parsed &&
            parsed.type === 'control_request' &&
            'request_id' in parsed &&
            'request' in parsed &&
            typeof parsed.request === 'object' &&
            parsed.request !== null &&
            'subtype' in parsed.request &&
            parsed.request.subtype === 'apply_flag_settings'
          ) {
            if ('settings' in parsed.request) {
              appliedSettings.push(parsed.request.settings)
            }
            const answer = JSON.stringify({
              type: 'control_response',
              response: { subtype: 'success', request_id: parsed.request_id, response: {} }
            })
            queueMicrotask(() => {
              eventListener?.({
                type: 'event',
                event: 'relayData',
                sessionId: relayInfo.relayId,
                payload: { seq: seq++, line: answer }
              })
            })
          }
        }
        return {}
      }
      if (type === 'relayClose') {
        queueMicrotask(() => {
          eventListener?.({
            type: 'event',
            event: 'relayExit',
            sessionId: relayInfo.relayId,
            payload: { code: 0, signal: null }
          })
        })
        return {}
      }
      return {}
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test daemon client implements only relay methods.
  const typedClient = client as unknown as DaemonClient
  installProviderRelayRoute({
    all: async () => [typedClient],
    current: async () => typedClient,
    idleStopMs: () => null,
    appVersion: '0.0.0-test'
  })
  const entry = { channel: providerRelayChannel(typedClient), info: relayInfo }
  rememberKeptProviderRelay(chatKey, entry)
  return {
    appliedSettings,
    close: () => {
      forgetKeptProviderRelay(chatKey, entry)
      installProviderRelayRoute(null)
    }
  }
}

async function reattachSession(
  sessionId: string,
  flagSettingsControl: 'supported' | 'unsupported' = 'supported'
): Promise<{ session: ClaudeSession; close: () => Promise<void> }> {
  const sessions = new Map<string, ClaudeSession>()
  const acquisitions = new ClaudeAcquisitionRegistry()
  const exits = new Map()
  await acquireClaudeSession({
    input: {
      identity: {
        sessionId,
        workspaceId: sessionId === BOT_A_CHAT ? 'folder:ws-a' : 'folder:ws-plain',
        hostId: LOCAL_EXECUTION_HOST_ID,
        agent: 'claude',
        providerHandle: null
      },
      fence: 1,
      spawnToken: 'spawn-1',
      events: undefined
    },
    deps: {
      resolveLaunch: async () => ({
        pathToClaudeCodeExecutable: 'claude',
        options: withForkClaudeFence(sessionId, {
          ...CLAUDE_STRUCTURED_BASE_OPTIONS,
          settings: {
            permissions: {
              allow: ['Bash(git status)'],
              deny: ['Read(//preexisting/**)']
            }
          }
        }),
        cwd: '/work',
        claudeConfigDir: '/config',
        providerSessionId: `provider-${sessionId}`,
        resumeLeafUuid: null,
        resumesTranscript: false,
        continuesChain: false,
        cliFlag: async () => flagSettingsControl
      }),
      readProcessStartTime: async () => 12345
    },
    sessions,
    acquisitions,
    exits,
    callbacks: {
      publish: (session) => {
        sessions.set(sessionId, session)
      },
      deliver: (_attempt, _id, run) => run(),
      emit: () => {},
      finishClose: () => {},
      handleExit: () => {},
      settleExit: async () => {}
    }
  })
  const session = sessions.get(sessionId)
  if (!session) {
    throw new Error('expected published ClaudeSession')
  }
  return {
    session,
    close: async () => {
      await session.connection.close().catch(() => {})
    }
  }
}

beforeEach(() => {
  store = ForkStore.inMemory()
})

afterEach(() => {
  installProviderRelayRoute(null)
})

describe('kept Claude session file fence refresh across restart', () => {
  it('refreshes the file fence on the first turn after reattach when another bot was added before reattach', async () => {
    let bots: BotEntry[] = [
      { id: 'bot-a', name: 'Bot A', folder: 'bot-a', folderWorkspaceId: 'ws-a' }
    ]
    setupBots(() => bots)
    const denyV1 = forkFenceRulesForSession(BOT_A_CHAT)
    expect(denyV1.some((rule) => rule.includes('bot-b'))).toBe(false)

    // Pre-restart kept daemon relay launched with only Bot A existing (no Bot B in its fence).
    const preRestartNote = claudeRelayKeepFor([], 'none', forkClaudeFenceKey(denyV1)).note
    const daemon = await installKeptDaemonRelay(BOT_A_CHAT, preRestartNote)

    // Bot B is created before Orca reattaches to Bot A's kept session.
    bots = [...bots, { id: 'bot-b', name: 'Bot B', folder: 'bot-b', folderWorkspaceId: 'ws-b' }]
    const denyV2 = forkFenceRulesForSession(BOT_A_CHAT)
    expect(denyV2.some((rule) => rule.includes('bot-b'))).toBe(true)

    const { session, close } = await reattachSession(BOT_A_CHAT, 'supported')
    try {
      // First turn after reattach must push the updated deny rules to the live kept process
      // while preserving pre-existing launch permissions (allow + earlier deny).
      await refreshForkClaudeFence(session, BOT_A_CHAT, 5_000)
      expect(daemon.appliedSettings).toHaveLength(1)
      expect(daemon.appliedSettings[0]).toEqual({
        permissions: {
          allow: ['Bash(git status)'],
          deny: ['Read(//preexisting/**)', ...denyV2]
        }
      })

      // Second turn with unchanged bots does not re-send applyFlagSettings.
      await refreshForkClaudeFence(session, BOT_A_CHAT, 5_000)
      expect(daemon.appliedSettings).toHaveLength(1)
    } finally {
      await close()
      daemon.close()
    }
  })

  it('fails closed with FORK_FENCE_STALE when reattaching to a changed fence on a CLI without applyFlagSettings', async () => {
    let bots: BotEntry[] = [
      { id: 'bot-a', name: 'Bot A', folder: 'bot-a', folderWorkspaceId: 'ws-a' }
    ]
    setupBots(() => bots)
    const denyV1 = forkFenceRulesForSession(BOT_A_CHAT)
    const preRestartNote = claudeRelayKeepFor([], 'none', forkClaudeFenceKey(denyV1)).note
    const daemon = await installKeptDaemonRelay(BOT_A_CHAT, preRestartNote)

    bots = [...bots, { id: 'bot-b', name: 'Bot B', folder: 'bot-b', folderWorkspaceId: 'ws-b' }]
    const { session, close } = await reattachSession(BOT_A_CHAT, 'unsupported')
    try {
      await expect(refreshForkClaudeFence(session, BOT_A_CHAT, 5_000)).rejects.toThrow(
        FORK_FENCE_STALE
      )
      expect(daemon.appliedSettings).toHaveLength(0)
    } finally {
      await close()
      daemon.close()
    }
  })

  it('does not let read-only launch inspections overwrite a live session fence', async () => {
    let bots: BotEntry[] = [
      { id: 'bot-a', name: 'Bot A', folder: 'bot-a', folderWorkspaceId: 'ws-a' }
    ]
    setupBots(() => bots)
    const applied: unknown[] = []

    // Start a fresh session (not reattached) with only Bot A.
    const sessions = new Map<string, ClaudeSession>()
    const acquisitions = new ClaudeAcquisitionRegistry()
    const exits = new Map()
    await acquireClaudeSession({
      input: {
        identity: {
          sessionId: BOT_A_CHAT,
          workspaceId: 'folder:ws-a',
          hostId: LOCAL_EXECUTION_HOST_ID,
          agent: 'claude',
          providerHandle: null
        },
        fence: 1,
        spawnToken: 'spawn-fresh',
        events: undefined
      },
      deps: {
        resolveLaunch: async () => ({
          pathToClaudeCodeExecutable: 'claude',
          options: withForkClaudeFence(BOT_A_CHAT, {
            ...CLAUDE_STRUCTURED_BASE_OPTIONS,
            settings: { permissions: { allow: ['Bash(git status)'] } }
          }),
          cwd: '/work',
          claudeConfigDir: '/config',
          providerSessionId: 'provider-fresh',
          resumeLeafUuid: null,
          resumesTranscript: false,
          continuesChain: false,
          cliFlag: async () => 'supported'
        }),
        openConnection: async () =>
          // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fake connection implements only lifecycle and applyFlagSettings.
          ({
            pid: 9999,
            spawned: Promise.resolve(),
            closed: false,
            exitVerdict: { root: 'live', tree: 'live' as const },
            applyFlagSettings: async (settings: Record<string, unknown>) => {
              applied.push(settings)
            },
            close: async () => true,
            send: async () => {}
          }) as unknown as Awaited<
            ReturnType<
              NonNullable<Parameters<typeof acquireClaudeSession>[0]['deps']['openConnection']>
            >
          >,
        readProcessStartTime: async () => 12345
      },
      sessions,
      acquisitions,
      exits,
      callbacks: {
        publish: (session) => {
          sessions.set(BOT_A_CHAT, session)
        },
        deliver: (_attempt, _id, run) => run(),
        emit: () => {},
        finishClose: () => {},
        handleExit: () => {},
        settleExit: async () => {}
      }
    })
    const liveSession = sessions.get(BOT_A_CHAT)!

    // Bot B is added, then a read-only inspection calls withForkClaudeFence without spawning.
    bots = [...bots, { id: 'bot-b', name: 'Bot B', folder: 'bot-b', folderWorkspaceId: 'ws-b' }]
    const denyV2 = forkFenceRulesForSession(BOT_A_CHAT)
    withForkClaudeFence(BOT_A_CHAT, {
      ...CLAUDE_STRUCTURED_BASE_OPTIONS,
      settings: { permissions: { allow: ['Bash(git status)'] } }
    })

    // Live session still needs its fence refreshed to include Bot B.
    await refreshForkClaudeFence(liveSession, BOT_A_CHAT, 5_000)
    expect(applied).toEqual([{ permissions: { allow: ['Bash(git status)'], deny: denyV2 } }])
  })

  it('avoids spurious FORK_FENCE_STALE on old CLIs when reattaching with unchanged rules, refreshes legacy notes without a fence key, and keeps non-bot sessions unfenced', async () => {
    const bots: BotEntry[] = [
      { id: 'bot-a', name: 'Bot A', folder: 'bot-a', folderWorkspaceId: 'ws-a' }
    ]
    setupBots(() => bots)
    const denyV1 = forkFenceRulesForSession(BOT_A_CHAT)

    // Unchanged rules with matching fence key on old CLI: no applyFlagSettings, no FORK_FENCE_STALE.
    const unchangedDaemon = await installKeptDaemonRelay(
      BOT_A_CHAT,
      claudeRelayKeepFor([], 'none', forkClaudeFenceKey(denyV1)).note
    )
    const unchanged = await reattachSession(BOT_A_CHAT, 'unsupported')
    try {
      await expect(
        refreshForkClaudeFence(unchanged.session, BOT_A_CHAT, 5_000)
      ).resolves.toBeUndefined()
      expect(unchangedDaemon.appliedSettings).toHaveLength(0)
    } finally {
      await unchanged.close()
      unchangedDaemon.close()
    }

    // Legacy launch note (no fence= key) on a bot session: refreshes fail-closed.
    const legacyDaemon = await installKeptDaemonRelay(
      BOT_A_CHAT,
      claudeRelayKeepFor([], 'none').note
    )
    const legacy = await reattachSession(BOT_A_CHAT, 'supported')
    try {
      await refreshForkClaudeFence(legacy.session, BOT_A_CHAT, 5_000)
      expect(legacyDaemon.appliedSettings).toHaveLength(1)
    } finally {
      await legacy.close()
      legacyDaemon.close()
    }

    // Non-bot session stays unfenced without calling applyFlagSettings.
    const plainDaemon = await installKeptDaemonRelay(
      PLAIN_CHAT,
      claudeRelayKeepFor([], 'none').note
    )
    const plain = await reattachSession(PLAIN_CHAT, 'unsupported')
    try {
      await expect(
        refreshForkClaudeFence(plain.session, PLAIN_CHAT, 5_000)
      ).resolves.toBeUndefined()
      expect(plainDaemon.appliedSettings).toHaveLength(0)
    } finally {
      await plain.close()
      plainDaemon.close()
    }
  })
})
