import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FORK_GATED_RPC_METHODS } from '../../shared/fork-bots/fork-gated-methods'
import { STATUS_SWEEP_DEFAULT_DORMANT_MS } from '../../shared/fork-bots/fork-status-sweep'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import {
  LOCAL_CLI_RPC_CALLER,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { classifyCommand } from '../fork-assistant/command-classification'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import { resolveForkCaller, type ForkCaller } from './fork-caller'
import {
  FORK_STATUS_SWEEP_UNAUTHORIZED,
  assertStatusSweepAuthorized,
  previewStatusSweep,
  runStatusSweep,
  runtimeStatusSweepDeps
} from './fork-status-sweep'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { mockSweepOwnerRequest } from './fork-status-sweep-owner.test-fixture'
import {
  BUILDER_BOT_ID,
  BUILDER_CHAT,
  HOUR_MS,
  OWNER_CALLER,
  SWEEP_TEST_NOW,
  UNUSED_RUNTIME,
  WILLY_BOT_ID,
  WILLY_HOME_CALLER,
  WILLY_HOME_CHAT,
  WILLY_OUTSIDE_CHAT,
  WILLY_UNRECORDED_CHAT,
  WILLY_YOURS_CALLER,
  WILLY_YOURS_CHAT,
  createSweepFixtureHarness,
  makeSweepFixtureRecord
} from './fork-status-sweep.test-fixture'

beforeEach(mockSweepOwnerRequest)

describe('status sweep authorization and RPC gating', () => {
  afterEach(() => {
    applyWindowOwnerRule(null)
  })

  it('permits direct owner and Willy in verified owner chats; rejects outside, worker, other bots, and unknown callers', () => {
    const h = createSweepFixtureHarness()
    const method = 'bots.fork.previewStatusSweep'

    expect(assertStatusSweepAuthorized(OWNER_CALLER, h.deps, method)).toEqual({
      kind: 'owner',
      botId: null,
      sessionId: null,
      chatId: null
    })
    expect(assertStatusSweepAuthorized(WILLY_YOURS_CALLER, h.deps, method)).toEqual({
      kind: 'assistant_owner_chat',
      botId: WILLY_BOT_ID,
      sessionId: WILLY_YOURS_CHAT,
      chatId: WILLY_YOURS_CHAT
    })
    expect(assertStatusSweepAuthorized(WILLY_HOME_CALLER, h.deps, method)).toEqual({
      kind: 'assistant_owner_chat',
      botId: WILLY_BOT_ID,
      sessionId: WILLY_HOME_CHAT,
      chatId: WILLY_HOME_CHAT
    })

    const rejectedCallers: ForkCaller[] = [
      { ...WILLY_YOURS_CALLER },
      { kind: 'bot', botId: WILLY_BOT_ID, sessionId: WILLY_OUTSIDE_CHAT, agent: false },
      { kind: 'bot', botId: WILLY_BOT_ID, sessionId: WILLY_UNRECORDED_CHAT, agent: false },
      { kind: 'bot', botId: WILLY_BOT_ID, sessionId: WILLY_YOURS_CHAT, agent: true },
      { kind: 'bot', botId: BUILDER_BOT_ID, sessionId: BUILDER_CHAT, agent: false },
      { kind: 'unknown' }
    ]
    for (const caller of rejectedCallers) {
      expect(() => assertStatusSweepAuthorized(caller, h.deps, method)).toThrow(
        FORK_STATUS_SWEEP_UNAUTHORIZED
      )
    }
  })

  it('gates all status-sweep RPC methods behind fork caller tokens and classifies them as free for verified owner chats', () => {
    applyWindowOwnerRule((deviceId) => deviceId === 'marked-owner-phone')
    for (const method of [
      'bots.fork.previewStatusSweep',
      'bots.fork.runStatusSweep',
      'bots.fork.startStatusSweep',
      'bots.fork.statusSweepStatus'
    ]) {
      expect(FORK_GATED_RPC_METHODS.has(method)).toBe(true)
      expect(classifyCommand(method).kind).toBe('free')
      expect(() => resolveForkCaller(method, {}, LOCAL_CLI_RPC_CALLER, undefined)).toThrow(
        'fork_caller_token_required'
      )
      const unmarkedPaired: RpcCallerIdentity = {
        kind: 'paired-device',
        deviceId: 'unmarked-device'
      }
      expect(() => resolveForkCaller(method, {}, unmarkedPaired, undefined)).toThrow(
        'fork_owner_only'
      )
      const markedOwnerPhone: RpcCallerIdentity = {
        kind: 'paired-device',
        deviceId: 'marked-owner-phone'
      }
      expect(resolveForkCaller(method, {}, markedOwnerPhone, undefined)).toEqual({ kind: 'owner' })
    }
  })
})

describe('status sweep preview, cutoff boundaries, and exclusions', () => {
  it('enforces strictly > 12h cutoff across both bot and agent chats with zero side effects', async () => {
    const botEligibleId = 'aaaaaaa1-1111-4111-8111-111111111111'
    const agentEligibleId = 'aaaaaaa2-2222-4222-8222-222222222222'
    const exact12hBotId = 'aaaaaaa3-3333-4333-8333-333333333333'
    const under12hAgentId = 'aaaaaaa4-4444-4444-8444-444444444444'

    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: botEligibleId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Dormant bot chat 12h+1ms',
        lastActiveAt: SWEEP_TEST_NOW - (STATUS_SWEEP_DEFAULT_DORMANT_MS + 1)
      }),
      makeSweepFixtureRecord({
        sessionId: agentEligibleId,
        workspaceId: 'wt-feature-1',
        workspaceKind: 'git-worktree',
        title: 'Dormant agent chat 12h+1s',
        lastActiveAt: SWEEP_TEST_NOW - (STATUS_SWEEP_DEFAULT_DORMANT_MS + 1000)
      }),
      makeSweepFixtureRecord({
        sessionId: exact12hBotId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Exact 12h boundary bot chat',
        lastActiveAt: SWEEP_TEST_NOW - STATUS_SWEEP_DEFAULT_DORMANT_MS
      }),
      makeSweepFixtureRecord({
        sessionId: under12hAgentId,
        workspaceId: 'wt-feature-2',
        workspaceKind: 'git-worktree',
        title: 'Recent agent chat',
        lastActiveAt: SWEEP_TEST_NOW - (STATUS_SWEEP_DEFAULT_DORMANT_MS - 1)
      })
    ])

    const preview = await previewStatusSweep(UNUSED_RUNTIME, WILLY_YOURS_CALLER, {}, h.deps)

    expect(preview.mode).toBe('preview')
    expect(preview.cutoffMs).toBe(STATUS_SWEEP_DEFAULT_DORMANT_MS)
    expect(preview.cutoffRule).toBe('strictly_greater_than')
    expect(preview.inventory).toEqual({
      totalSeen: 4,
      botChatsSeen: 2,
      agentChatsSeen: 2,
      eligible: 2,
      eligibleBotChats: 1,
      eligibleAgentChats: 1,
      skipped: 2,
      duplicatesCollapsed: 0
    })
    expect(preview.unavailableScopes).toEqual([])
    expect(h.executeReview).not.toHaveBeenCalled()
    expect(h.archiveChat).not.toHaveBeenCalled()

    const byId = new Map(preview.chats.map((chat) => [chat.chatId, chat]))
    expect(byId.get(botEligibleId)).toMatchObject({
      chatKind: 'bot',
      botName: 'Builder',
      eligible: true,
      disposition: 'eligible',
      dormantMs: STATUS_SWEEP_DEFAULT_DORMANT_MS + 1
    })
    expect(byId.get(agentEligibleId)).toMatchObject({
      chatKind: 'agent',
      worktreeId: 'wt-feature-1',
      eligible: true,
      disposition: 'eligible',
      dormantMs: STATUS_SWEEP_DEFAULT_DORMANT_MS + 1000
    })
    expect(byId.get(exact12hBotId)).toMatchObject({
      eligible: false,
      disposition: 'skipped',
      skipReason: 'within_dormancy_cutoff',
      dormantMs: STATUS_SWEEP_DEFAULT_DORMANT_MS
    })
    expect(byId.get(under12hAgentId)).toMatchObject({
      eligible: false,
      disposition: 'skipped',
      skipReason: 'within_dormancy_cutoff',
      dormantMs: STATUS_SWEEP_DEFAULT_DORMANT_MS - 1
    })
  })

  it('accounts for every excluded/uncheckable chat with title, owner identifier, reason, and unavailable scopes', async () => {
    const archivedId = 'bbbbbbb1-1111-4111-8111-111111111111'
    const busyId = 'bbbbbbb2-2222-4222-8222-222222222222'
    const queuedId = 'bbbbbbb3-3333-4333-8333-333333333333'
    const childWorkerParentId = 'bbbbbbb4-4444-4444-8444-444444444444'
    const workerId = 'bbbbbbb5-5555-4555-8555-555555555555'
    const bgRunId = 'bbbbbbb6-6666-4666-8666-666666666666'
    const protectedId = 'bot-group-member-room-1-builder'
    const emptyId = 'bbbbbbb8-8888-4888-8888-888888888888'
    const remoteId = 'bbbbbbb9-9999-4999-8999-999999999999'

    const dormantAt = SWEEP_TEST_NOW - 24 * HOUR_MS
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: WILLY_YOURS_CHAT,
        workspaceId: folderWorkspaceKey('willy-home'),
        title: 'Willy owner chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: archivedId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Already archived chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: busyId,
        workspaceId: 'wt-busy',
        workspaceKind: 'git-worktree',
        title: 'Running agent chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: queuedId,
        workspaceId: 'wt-queued',
        workspaceKind: 'git-worktree',
        title: 'Queued agent chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: childWorkerParentId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Chat with live worker',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: workerId,
        workspaceId: 'wt-worker',
        workspaceKind: 'git-worktree',
        title: 'Dispatched worker chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: bgRunId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Look around',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: protectedId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Group room member session',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: emptyId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Fresh empty chat',
        lastActiveAt: dormantAt,
        neverStarted: true
      }),
      makeSweepFixtureRecord({
        sessionId: remoteId,
        workspaceId: 'wt-remote',
        workspaceKind: 'git-worktree',
        executionHostId: 'ssh:remote-box',
        title: 'Remote agent chat',
        lastActiveAt: dormantAt
      })
    ])

    h.archives.set(archivedId, { archivedAt: SWEEP_TEST_NOW - 3600_000, sessionId: archivedId })
    h.busySessions.add(busyId)
    h.queuedSessions.add(queuedId)
    h.activeWorkerParents.add(childWorkerParentId)
    h.workerSessions.add(workerId)
    h.lookAroundSessions.add(bgRunId)

    const preview = await previewStatusSweep(UNUSED_RUNTIME, WILLY_YOURS_CALLER, {}, h.deps)
    expect(preview.inventory.totalSeen).toBe(10)
    expect(preview.inventory.eligible).toBe(0)
    expect(preview.inventory.skipped).toBe(10)

    const reasonById = new Map(preview.chats.map((c) => [c.chatId, c.skipReason]))
    expect(reasonById.get(WILLY_YOURS_CHAT)).toBe('caller_chat')
    expect(reasonById.get(archivedId)).toBe('already_archived')
    expect(reasonById.get(busyId)).toBe('active_or_busy')
    expect(reasonById.get(queuedId)).toBe('active_or_busy')
    expect(reasonById.get(childWorkerParentId)).toBe('active_or_busy')
    expect(reasonById.get(workerId)).toBe('worker_chat')
    expect(reasonById.get(bgRunId)).toBe('background_run')
    expect(reasonById.get(protectedId)).toBe('protected_chat')
    expect(reasonById.get(emptyId)).toBe('empty_chat')
    expect(reasonById.get(remoteId)).toBe('other_host')

    const chatById = new Map(preview.chats.map((c) => [c.chatId, c]))
    expect(chatById.get(archivedId)).toMatchObject({
      title: 'Already archived chat',
      botName: 'Builder',
      reason: 'Chat is already archived.'
    })
    expect(chatById.get(remoteId)).toMatchObject({
      title: 'Remote agent chat',
      workspaceId: 'wt-remote',
      reason: expect.stringContaining('ssh:remote-box')
    })
    expect(chatById.get(protectedId)).toMatchObject({
      title: 'Group room member session',
      botName: 'Builder',
      reason: expect.stringContaining('bot group room member')
    })
    expect(preview.unavailableScopes).toContainEqual(
      expect.objectContaining({
        scope: 'remote_execution_hosts',
        code: 'other_host_chats_excluded'
      })
    )
  })

  it('surfaces unavailableScopes when the session store cannot be read', async () => {
    const h = createSweepFixtureHarness()
    h.setStoreAvailable(false)

    const preview = await previewStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    expect(preview.inventory.totalSeen).toBe(0)
    expect(preview.unavailableScopes).toContainEqual(
      expect.objectContaining({
        scope: 'local_structured_sessions',
        code: 'session_store_unavailable'
      })
    )
  })

  it('reports configured remote/paired hosts in unavailableScopes even when zero foreign-host records exist locally', async () => {
    const localId = 'ddddddd9-9999-4999-8999-999999999991'
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: localId,
        workspaceId: 'wt-local-only',
        workspaceKind: 'git-worktree',
        title: 'Local dormant chat',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS
      })
    ])
    h.setRemoteHostsListing({
      hosts: [
        { hostId: 'runtime:env-mac-studio', label: 'Mac Studio', kind: 'paired_server' },
        { hostId: 'ssh:build-box', label: 'Build Box', kind: 'ssh_host' }
      ],
      unavailableReason: 'WSL status probe unavailable'
    })

    const preview = await previewStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    const run = await runStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)

    for (const report of [preview, run]) {
      expect(report.unavailableScopes).toContainEqual(
        expect.objectContaining({
          scope: 'remote_hosts',
          code: 'remote_hosts_not_enumerated',
          reason: expect.stringContaining('Mac Studio [runtime:env-mac-studio]')
        })
      )
      expect(report.unavailableScopes).toContainEqual(
        expect.objectContaining({
          scope: 'remote_hosts',
          code: 'remote_hosts_not_enumerated',
          reason: expect.stringContaining('Build Box [ssh:build-box]')
        })
      )
      expect(report.unavailableScopes).toContainEqual(
        expect.objectContaining({
          scope: 'remote_hosts',
          code: 'remote_host_inventory_unavailable',
          reason: expect.stringContaining('WSL status probe unavailable')
        })
      )
    }
  })

  it('wires real protected_chat, child-worker, and remote-host discovery in runtimeStatusSweepDeps', async () => {
    const parentSessionId = 'abababab-1111-4111-8111-111111111111'
    const idleSessionId = 'abababab-2222-4222-8222-222222222222'
    const fakeRuntimeStub = {
      bots: { list: () => [] },
      lookAround: { botOfLook: () => null, botOfTidyUp: () => null },
      getExistingOrchestrationDb: () => ({
        listDispatchLinksCreatedByAny: ({ orcaSessionIds }: { orcaSessionIds: string[] }) =>
          orcaSessionIds.includes(parentSessionId) ? [{ status: 'dispatched' }] : []
      }),
      requireStore: () => ({
        getSshTargets: () => [{ id: 'gpu-1', label: 'GPU Server' }],
        getRepos: () => [{ id: 'r1', executionHostId: 'ssh:repo-host' }],
        getProjectHostSetups: () => [{ projectId: 'p1', hostId: 'runtime:paired-1' }]
      })
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test only invokes isProtectedChat, hasActiveChildWorkers, and listRemoteHosts on runtimeStatusSweepDeps.
    const fakeRuntime = fakeRuntimeStub as unknown as OrcaRuntimeService

    const deps = runtimeStatusSweepDeps(fakeRuntime)
    const groupRecord = makeSweepFixtureRecord({
      sessionId: 'bot-group-member-room-9-willy',
      workspaceId: folderWorkspaceKey('willy-home')
    })
    const ordinaryRecord = makeSweepFixtureRecord({
      sessionId: idleSessionId,
      workspaceId: folderWorkspaceKey('willy-home')
    })

    expect(deps.isProtectedChat(groupRecord, groupRecord.sessionId)).toContain('group room')
    expect(deps.isProtectedChat(ordinaryRecord, ordinaryRecord.sessionId)).toBeNull()
    expect(deps.hasActiveChildWorkers(parentSessionId, parentSessionId)).toBe(true)
    expect(deps.hasActiveChildWorkers(idleSessionId, idleSessionId)).toBe(false)

    const remoteScope = await deps.listRemoteHosts()
    expect(remoteScope.hosts.map((entry) => entry.hostId)).toEqual(
      expect.arrayContaining(['runtime:paired-1', 'ssh:gpu-1', 'ssh:repo-host'])
    )
  })
})
