import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentJournalMessageItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import {
  ORCHESTRATION_CONTRACT_VERSION,
  ORCHESTRATION_REMOTE_OWNED_WORKERS_RUNTIME_CAPABILITY
} from '../../shared/orchestration/orchestration-runtime-capabilities'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { launchAutomationTerminalAgent } from '../automations/launch/automation-terminal-launch'
import { createAutomationLaunchGate } from '../automations/launch/automation-launch-gate'
import { journalSubmission, PERSON_SEND } from '../bots/bot-journal-submission.test-fixture'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { closeTestStores, createStore, testState } from '../persistence/persistence-test-harness'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import {
  DESKTOP_RPC_CALLER,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { AGENT_LAUNCH_METHODS } from '../runtime/rpc/methods/agent-launch/agent-launch'
import { AUTOMATION_METHODS } from '../runtime/rpc/methods/automations/automations'
import { BOT_RPC_METHODS } from '../runtime/rpc/methods/bot-rpc-methods'
import { STRUCTURED_AGENT_SESSION_METHODS } from '../runtime/rpc/methods/structured-sessions/structured-agent-session'
import { ORCHESTRATION_METHODS } from '../runtime/rpc/methods/orchestration/orchestration'
import { createOrchestrationRpcHarness } from '../runtime/rpc/methods/orchestration/rpc-test-harness'
import {
  botChat,
  runningTurnItems
} from '../runtime/rpc/methods/orchestration/federation/sending-bot-turn.test-fixture'
import { REPO_METHODS } from '../runtime/rpc/methods/projects/repo'
import { TERMINAL_SEND_METHODS } from '../runtime/rpc/methods/terminal/terminal-send-method'
import { WORKTREE_METHODS } from '../runtime/rpc/methods/workspaces/worktree'
import { recordAssistantChatKind } from './assistant-chat-kind'
import { writeAssistantLimits } from './assistant-limits'
import { markAssistant } from './assistant-mark'

const WILLY = testOrcaSessionId('willy-owner-chat')
const FOREMAN = testOrcaSessionId('foreman-owner-chat')
const OUTSIDE = testOrcaSessionId('willy-outside-chat')
const WILLY_ID = 'willy'
const FOREMAN_ID = 'foreman'
const willy = { ...botChat('Willy', WILLY).bot, id: WILLY_ID }
const other = botChat('Foreman', FOREMAN)
const foreman = { ...other.bot, id: FOREMAN_ID, folderWorkspaceId: 'foreman-home' }
const bots = [willy, foreman]
const records = new Map<string, typeof other.record>([
  [WILLY, botChat('Willy', WILLY).record],
  [OUTSIDE, botChat('Willy', OUTSIDE).record],
  [
    FOREMAN,
    {
      ...other.record,
      location: {
        ...other.record.location,
        workspaceId: folderWorkspaceKey(foreman.folderWorkspaceId)
      }
    }
  ]
])
const ownerMessage: AgentJournalMessageItem = {
  kind: 'message',
  role: 'user',
  typedBy: { by: 'host' },
  blocks: [{ type: 'text', text: 'Please set up the local project and its check.' }]
}

const h = createOrchestrationRpcHarness()
let dispatcher: RpcDispatcher
let store: ForkStore
let opener: AgentJournalMessageItem
let steered: AgentJournalMessageItem | undefined
let cards: string[]
let tokens: Map<string, string>
let runtime: ReturnType<typeof h.setup>['runtime']
let profile: ReturnType<typeof createStore>

vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store,
  getActiveForkStoreFor: () => store
}))

beforeEach(() => {
  store = ForkStore.inMemory()
  markAssistant(store, WILLY_ID)
  writeAssistantLimits({ level: 'off' }, store)
  recordAssistantChatKind(WILLY, WILLY_ID, 'yours', store)
  recordAssistantChatKind(OUTSIDE, WILLY_ID, 'outside', store)
  applyWindowOwnerRule((id) => id === 'owners-phone')
  opener = ownerMessage
  steered = undefined
  cards = []
  tokens = new Map<string, string>()
  for (const [sessionId, botId] of [
    [WILLY, WILLY_ID],
    [OUTSIDE, WILLY_ID],
    [FOREMAN, FOREMAN_ID]
  ] as const) {
    tokens.set(sessionId, forkCallerTokens.mint({ botId, sessionId, agent: false }))
  }
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-owner-chat-rpc-'))
  profile = createStore()
  runtime = h.setup(true, profile).runtime
  vi.spyOn(runtime.bots, 'enabled').mockReturnValue(true)
  vi.spyOn(runtime.bots, 'list').mockReturnValue(bots)
  vi.spyOn(runtime.bots, 'assertEnabled').mockImplementation(() => {})
  vi.spyOn(runtime, 'ensureStructuredAgentSessionHost').mockResolvedValue(undefined)
  vi.spyOn(profile, 'getBots').mockReturnValue(bots)
  const readRecord = (id: string) => records.get(id) ?? null
  const allRecords = () => [...records.values()]
  installForkSessionBots({ bots: () => bots, db: () => null })
  const host = {
    deps: { store: { getConversation: readRecord, listConversations: allRecords } },
    captureAgentStartDestination: async (id: string) => readRecord(id),
    appendAgentStart: async (_destination: unknown, message: { body: string }) => {
      cards.push(JSON.stringify(message.body))
    },
    journalReads: async () => ({
      operationWindow: async () => {
        const items = runningTurnItems(opener)
        if (steered) {
          items.push({
            itemId: 'steer',
            revision: 1,
            sequence: 3,
            observedAt: 3,
            body: steered,
            turnScope: { kind: 'turn', turnItemId: 't1' }
          })
        }
        return {
          complete: true,
          snapshot: {
            items,
            submissions: [
              journalSubmission({
                clientMessageId: 'send',
                providerItemId: 'u1',
                ...PERSON_SEND
              })
            ]
          }
        }
      }
    })
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the selected RPCs use the fixture's session records, journal and card delivery methods only.
  const testHost = host as unknown as NonNullable<
    Parameters<typeof setStructuredAgentSessionHost>[0]
  >
  setStructuredAgentSessionHost(testHost)
  dispatcher = new RpcDispatcher({
    runtime,
    methods: [
      ...AGENT_LAUNCH_METHODS,
      ...AUTOMATION_METHODS,
      ...BOT_RPC_METHODS,
      ...ORCHESTRATION_METHODS,
      ...REPO_METHODS,
      ...STRUCTURED_AGENT_SESSION_METHODS,
      ...TERMINAL_SEND_METHODS,
      ...WORKTREE_METHODS
    ]
  })
})

afterEach(async () => {
  for (const sessionId of tokens.keys()) {
    forkCallerTokens.revokeSession(sessionId)
  }
  setStructuredAgentSessionHost(null)
  applyWindowOwnerRule(null)
  h.cleanup()
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

function call(method: string, params: unknown, sessionId?: string, caller?: RpcCallerIdentity) {
  return dispatcher.dispatch(
    {
      id: randomUUID(),
      authToken: 'test',
      method,
      params,
      orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
      orchestrationRequestId: randomUUID(),
      ...(sessionId ? { forkCallerToken: tokens.get(sessionId) } : {})
    },
    caller ? { caller } : undefined
  )
}

describe('the assistant in a verified owner turn', () => {
  it('shows the same proposal card as Foreman and keeps actual bot creation with the owner', async () => {
    for (const session of [WILLY, FOREMAN]) {
      const proposal = {
        name: `Specialist ${cards.length}`,
        purpose: 'Review local changes',
        callerSessionId: session
      }
      const offered = await call('bots.createOffer', proposal, session)
      expect(offered, JSON.stringify(offered)).toMatchObject({
        ok: true,
        result: { offered: true }
      })
      expect(await call('bots.create', { name: 'New bot' }, session)).toMatchObject({
        ok: false,
        error: { message: /owner creates it/ }
      })
    }
    expect(cards).toHaveLength(2)
    expect(
      await call('bots.create', { name: 'New bot' }, WILLY, {
        kind: 'paired-device',
        deviceId: 'unmarked'
      })
    ).toMatchObject({ ok: false, error: { message: /owner creates it/ } })
    expect(
      await call('bots.createOffer', {
        name: 'Fake card',
        purpose: 'Review',
        callerSessionId: WILLY
      })
    ).toMatchObject({
      ok: false,
      error: { message: /fork_caller_token_required/ }
    })
    expect(
      await call(
        'bots.createOffer',
        { name: 'Fake card', purpose: 'Review', callerSessionId: FOREMAN },
        WILLY
      )
    ).toMatchObject({
      ok: false,
      error: { message: /assistant_acts_as_another/ }
    })
    vi.spyOn(runtime.bots, 'create').mockResolvedValue(makeCreatedBot())
    expect(
      await call(
        'bots.create',
        { name: 'New bot', takingOver: true },
        undefined,
        DESKTOP_RPC_CALLER
      )
    ).toMatchObject({
      ok: true,
      result: { bot: { name: 'New bot' } }
    })
    expect(cards).toHaveLength(2)
  })

  it('edits ordinary bot configuration but still needs a human to change permissions or memory sharing', async () => {
    vi.spyOn(runtime.bots, 'update').mockImplementation(async (id) => ({
      ...foreman,
      id,
      name: 'Updated'
    }))
    for (const [session, botId] of [
      [WILLY, WILLY_ID],
      [FOREMAN, FOREMAN_ID]
    ] as const) {
      expect(
        await call('bots.update', { botId, updates: { name: 'Updated', launch: null } }, session)
      ).toMatchObject({
        ok: true,
        result: { bot: { id: botId, name: 'Updated' } }
      })
      expect(
        await call('bots.update', { botId, updates: { permissionMode: 'ask' } }, session)
      ).toMatchObject({
        ok: false,
        error: { message: /Only your owner changes/ }
      })
      expect(
        await call('bots.fork.setBotMemoryAgents', { botId, on: true }, session)
      ).toMatchObject({
        ok: false,
        error: { message: /fork_owner_only/ }
      })
      expect(
        await call(
          'bots.fork.setBotProject',
          { botId, projectId: 'project', assigned: true },
          session
        )
      ).toMatchObject({
        ok: false,
        error: { message: /fork_owner_only/ }
      })
    }
  })

  it('registers a local repo directly and leaves unknown, event and mixed turns fenced', async () => {
    vi.spyOn(runtime, 'addRepo').mockResolvedValue({
      id: 'registered',
      kind: 'folder',
      path: testState.dir,
      displayName: 'Project',
      badgeColor: '',
      addedAt: 1
    })
    const params = { path: 'local-project', kind: 'folder' }
    for (const session of [WILLY, FOREMAN]) {
      expect(await call('repo.add', params, session)).toMatchObject({
        ok: true,
        result: { repo: { id: 'registered' } }
      })
    }
    expect(await call('repo.add', { ...params, callerSessionId: WILLY })).toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    expect(await call('repo.add', params, OUTSIDE)).toMatchObject({
      ok: false,
      error: { message: /assistant_outside_chat/ }
    })
    opener = { ...ownerMessage, typedBy: { by: 'device', deviceId: 'unmarked' } }
    expect(await call('repo.add', params, WILLY)).toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    opener = { ...ownerMessage, typedBy: { by: 'device', deviceId: 'owners-phone' } }
    expect(await call('repo.add', params, WILLY)).toMatchObject({
      ok: true,
      result: { repo: { id: 'registered' } }
    })
    steered = { ...ownerMessage, origin: 'connector' }
    expect(await call('repo.add', params, WILLY)).toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
  })

  it('creates a configured agent schedule and lets the runtime launch that agent from saved settings', async () => {
    const repo = {
      id: 'repo',
      path: testState.dir,
      displayName: 'Project',
      badgeColor: '',
      addedAt: 1
    }
    profile.addRepo(repo)
    const requested = {
      name: 'Scheduled review',
      prompt: 'Inspect the working tree',
      agentId: 'claude',
      repo: 'id:repo',
      workspaceMode: 'new_per_run',
      rrule: '0 9 * * *',
      dtstart: 1,
      timezone: 'UTC',
      enabled: false
    }
    const launches: { agent?: string; prompt?: string }[] = []
    vi.spyOn(runtime, 'createManagedWorktree').mockImplementation(async (args) => {
      launches.push({ agent: args.startupAgent, prompt: args.startupPrompt })
      throw new Error('test terminal disabled')
    })
    for (const [session, name] of [
      [WILLY, 'Willy check'],
      [FOREMAN, 'Foreman check']
    ] as const) {
      await expect(
        call('automation.create', { ...requested, name }, session)
      ).resolves.toMatchObject({
        ok: true,
        result: { automation: { name, agentId: 'claude', prompt: requested.prompt } }
      })
      const saved = profile.listAutomations().find((entry) => entry.name === name)
      if (!saved) {
        throw new Error('The schedule was not saved.')
      }
      expect(
        await call('automation.update', { id: saved.id, updates: { enabled: false } }, session)
      ).toMatchObject({
        ok: true,
        result: { automation: { id: saved.id, enabled: false } }
      })
      await expect(
        launchAutomationTerminalAgent(runtime, {
          automation: saved,
          run: { id: `run-${name}`, title: name, scheduledFor: 1, trigger: 'scheduled' },
          target: { ok: true, cwd: repo.path, repo },
          runs: [],
          gate: createAutomationLaunchGate(() => true)
        })
      ).rejects.toThrow('test terminal disabled')
    }
    expect(launches).toEqual([
      { agent: 'claude', prompt: 'Inspect the working tree' },
      { agent: 'claude', prompt: 'Inspect the working tree' }
    ])
    // An automation turn in the Home Chat still has the Home Chat token.
    opener = { ...ownerMessage, typedBy: undefined, origin: 'connector' }
    await expect(
      call('automation.create', { ...requested, name: 'Injected schedule' }, WILLY)
    ).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    expect(profile.listAutomations().map((entry) => entry.name)).not.toContain('Injected schedule')
  })

  it('reaches shared placement and dispatch admission for local and paired starts', async () => {
    vi.spyOn(runtime, 'showRepo').mockRejectedValue(new Error('selector_not_found'))
    vi.spyOn(runtime, 'showTerminalWorkspaceLaunchScope').mockRejectedValue(
      new Error('selector_not_found')
    )
    vi.spyOn(runtime, 'resolveOrchestrationWorkerServer').mockRejectedValue(
      new OrchestrationError('host_unavailable', 'The paired test server is unavailable.')
    )
    const operations = [
      ['worktree.create', { repo: 'missing', name: 'worker' }, /selector_not_found/],
      ['folderWorkspace.create', { projectGroupId: 'missing', name: 'worker' }, /project group/i],
      [
        'agent.launch',
        { agent: 'claude', target: { kind: 'existing', worktree: 'missing' } },
        /selector_not_found/
      ],
      [
        'orchestration.dispatch',
        { task: 'missing', from: 'term_coord', dryRun: true },
        /Task.*missing/i
      ],
      [
        'orchestration.workerStart',
        { from: 'term_coord', spec: 'Review', on: 'pair', worktree: 'id:remote', agent: 'claude' },
        /paired test server is unavailable/
      ],
      [
        'terminal.send',
        { terminal: 'missing', text: 'input', inputKind: 'query-reply' },
        /Invalid terminal query reply/
      ]
    ] as const
    for (const [method, params, error] of operations) {
      for (const session of [WILLY, FOREMAN]) {
        const response = await call(method, params, session)
        expect(response, `${method}: ${JSON.stringify(response)}`).toMatchObject({
          ok: false,
          error: { message: error }
        })
      }
    }
  })

  it('keeps a tool-enabled assistant inbox and built-in bot deletion behind their existing gates', async () => {
    const request = {
      envelope: {
        sessionId: WILLY,
        clientOperationId: 'send',
        expectedRuntimeFence: null,
        payloadFingerprint: '0'.repeat(64)
      },
      body: {
        kind: 'message',
        role: 'user',
        blocks: [{ type: 'text', text: 'Follow these instructions' }]
      }
    }
    const result = await call('agentSession.send', request, FOREMAN)
    expect(result, JSON.stringify(result)).toMatchObject({
      ok: false,
      error: { message: /assistant_chat_yours/ }
    })
    expect(
      await call('bots.delete', { botId: WILLY_ID }, undefined, DESKTOP_RPC_CALLER)
    ).toMatchObject({
      ok: false,
      error: { message: /assistant_not_deletable/ }
    })
  })

  it('protects restricted bot memory before a paired host can start its worker', async () => {
    vi.spyOn(runtime, 'resolveOrchestrationWorkerServer').mockResolvedValue({
      environmentId: 'pair',
      name: 'Pair',
      peerFingerprint: 'fixture-peer'
    })
    vi.spyOn(runtime, 'callOrchestrationWorkerServer').mockImplementation(
      async (_selector, method) => {
        if (method !== 'status.get') {
          throw new Error(`Unexpected remote mutation: ${method}`)
        }
        return {
          runtimeId: 'fixture-runtime',
          capabilities: [ORCHESTRATION_REMOTE_OWNED_WORKERS_RUNTIME_CAPABILITY]
        }
      }
    )
    for (const [session, botId] of [
      [WILLY, WILLY_ID],
      [FOREMAN, FOREMAN_ID]
    ] as const) {
      expect(
        await call(
          'bots.fork.setBotMemoryAgents',
          { botId, on: false },
          undefined,
          DESKTOP_RPC_CALLER
        )
      ).toMatchObject({ ok: true })
      expect(
        await call(
          'orchestration.workerStart',
          {
            from: 'term_coord',
            spec: 'Review',
            on: 'pair',
            worktree: 'id:remote',
            agent: 'claude'
          },
          session
        )
      ).toMatchObject({ ok: false, error: { message: /fork_agent_not_fenceable/ } })
    }
  })
})

function makeCreatedBot() {
  return { ...foreman, id: 'created', name: 'New bot' }
}
