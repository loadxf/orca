import { randomUUID } from 'node:crypto'
import { registerAssistantAskHandlers } from '../ipc/fork-bots/assistant-ask-handlers'
import { clearTrustedUIRendererWebContentsId, setTrustedUIRendererWebContentsId } from '../ipc/ui'
import type { IpcHandleListener } from '../ipc/lazy-ipc-handle-group'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import type { AgentJournalMessageItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import {
  AGENT_SESSION_ACCEPTED_SEND_RUNTIME_CAPABILITY,
  STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY
} from '../../shared/agent-session/capabilities/agent-session-runtime-capabilities'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { structuredAgentSessionMessageSendMutation } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../shared/orchestration/orchestration-runtime-capabilities'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import {
  forkStoreFile,
  getActiveForkStore,
  loadActiveForkStore,
  type ForkStore
} from '../fork-store/fork-store'
import { initOrcaProfilePaths } from '../orca-profiles/profile-storage-paths'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { closeTestStores, createStore, testState } from '../persistence/persistence-test-harness'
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
import { botChat } from '../runtime/rpc/methods/orchestration/federation/sending-bot-turn.test-fixture'
import { REPO_METHODS } from '../runtime/rpc/methods/projects/repo'
import { TERMINAL_SEND_METHODS } from '../runtime/rpc/methods/terminal/terminal-send-method'
import { COMPUTER_METHODS } from '../runtime/rpc/methods/computer/computer'
import { WORKTREE_METHODS } from '../runtime/rpc/methods/workspaces/worktree'
import { recordAssistantChatKind } from './assistant-chat-kind'
import { writeAssistantLimits } from './assistant-limits'
import { assistantBotId, markAssistant } from './assistant-mark'
import { assistantOwnerRpcHostFixture } from './assistant-owner-chat-host.test-fixture'

export const WILLY = testOrcaSessionId('willy-owner-chat')
export const FOREMAN = testOrcaSessionId('foreman-owner-chat')
export const OUTSIDE = testOrcaSessionId('willy-outside-chat')
export const WORKER = testOrcaSessionId('willy-project-worker')
export const ASSIGNED = 'project::C:/test/assigned'
export const SIBLING = 'project::C:/test/sibling'
export const WILLY_ID = 'willy'
export const FOREMAN_ID = 'foreman'
const TEST_RENDERER_ID = 42
export const willy = { ...botChat('Willy', WILLY).bot, id: WILLY_ID }
const other = botChat('Foreman', FOREMAN)
export const foreman = { ...other.bot, id: FOREMAN_ID, folderWorkspaceId: 'foreman-home' }
export const bots = [willy, foreman]
export const ownerMessage: AgentJournalMessageItem = {
  kind: 'message',
  role: 'user',
  typedBy: { by: 'host' },
  blocks: [{ type: 'text', text: 'Please set up the local project and its check.' }]
}

const h = createOrchestrationRpcHarness()
let dispatcher: RpcDispatcher
export let store: ForkStore
export const turn: {
  opener: AgentJournalMessageItem
  steered?: AgentJournalMessageItem
  prior: boolean
  newProvider: boolean
  receiptIncarnation?: string
} = { opener: ownerMessage, prior: false, newProvider: true }
export let records: Map<string, ReturnType<typeof agentSessionRecordFixture>>
export let cards: string[]
export let tokens: Map<string, string>
export let runtime: ReturnType<typeof h.setup>['runtime']
export let db: ReturnType<typeof h.setup>['db']
export let profile: ReturnType<typeof createStore>

beforeEach(async () => {
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-owner-chat-rpc-'))
  profile = createStore()
  initOrcaProfilePaths()
  mkdirSync(dirname(forkStoreFile('assistant-owner-rpc-fixture')), { recursive: true })
  await loadActiveForkStore('assistant-owner-rpc-fixture')
  store = getActiveForkStore()
  markAssistant(store, WILLY_ID)
  writeAssistantLimits({ level: 'off' }, store)
  recordAssistantChatKind(WILLY, WILLY_ID, 'yours', store)
  recordAssistantChatKind(OUTSIDE, WILLY_ID, 'outside', store)
  applyWindowOwnerRule((id) => id === 'owners-phone')
  turn.opener = ownerMessage
  turn.steered = undefined
  turn.prior = false
  turn.newProvider = true
  delete turn.receiptIncarnation
  records = new Map(
    (
      [
        [WILLY, willy],
        [OUTSIDE, willy],
        [FOREMAN, foreman]
      ] as const
    ).map(([sessionId, bot]) => {
      const record = agentSessionRecordFixture(agentSessionLeaseFixture({ sessionId }))
      const lease = {
        ...record.lease,
        claimStatus: 'released' as const,
        runtimeFence: 1,
        ownerProcess: null,
        reservedSpawnToken: null,
        handoffStage: null
      }
      return [
        sessionId,
        {
          ...record,
          location: {
            ...record.location,
            workspaceId: folderWorkspaceKey(bot.folderWorkspaceId),
            workspaceKind: 'folder'
          },
          providerHandleChain: [],
          lease
        }
      ]
    })
  )
  cards = []
  tokens = new Map<string, string>()
  for (const [sessionId, botId] of [
    [WILLY, WILLY_ID],
    [OUTSIDE, WILLY_ID],
    [FOREMAN, FOREMAN_ID]
  ] as const) {
    tokens.set(sessionId, forkCallerTokens.mint({ botId, sessionId, agent: false }))
  }
  const state = h.setup(true, profile)
  runtime = state.runtime
  db = state.db
  vi.spyOn(runtime, 'getExternalConversationSeam').mockReturnValue(null)
  vi.spyOn(runtime.botWork, 'turnOf').mockResolvedValue(null)
  vi.spyOn(runtime.botWork, 'started').mockResolvedValue(undefined)
  vi.spyOn(runtime, 'notifyMessageArrived').mockImplementation(() => {})
  vi.spyOn(runtime.bots, 'enabled').mockReturnValue(true)
  vi.spyOn(runtime.bots, 'list').mockReturnValue(bots)
  vi.spyOn(runtime.bots, 'assertEnabled').mockImplementation(() => {})
  vi.spyOn(runtime, 'ensureStructuredAgentSessionHost').mockResolvedValue(undefined)
  vi.spyOn(profile, 'getBots').mockReturnValue(bots)
  installForkSessionBots({ bots: () => bots, db: () => runtime.getExistingOrchestrationDb() })
  setStructuredAgentSessionHost(
    assistantOwnerRpcHostFixture({ sessionId: WILLY, records, cards, tokens, turn, ownerMessage })
  )
  dispatcher = new RpcDispatcher({
    runtime,
    methods: [
      ...AGENT_LAUNCH_METHODS,
      ...AUTOMATION_METHODS,
      ...BOT_RPC_METHODS,
      ...COMPUTER_METHODS,
      ...ORCHESTRATION_METHODS,
      ...REPO_METHODS,
      ...STRUCTURED_AGENT_SESSION_METHODS,
      ...TERMINAL_SEND_METHODS,
      ...WORKTREE_METHODS
    ]
  })
  for (const id of [WILLY, FOREMAN]) {
    const sent = await call('agentSession.send', sendMessage(id), undefined, DESKTOP_RPC_CALLER)
    expect(sent, JSON.stringify(sent)).toMatchObject({ ok: true, result: { ok: true } })
  }
})

afterEach(async () => {
  clearTrustedUIRendererWebContentsId(TEST_RENDERER_ID)
  for (const sessionId of tokens.keys()) {
    forkCallerTokens.revokeSession(sessionId)
  }
  setStructuredAgentSessionHost(null)
  applyWindowOwnerRule(null)
  h.cleanup()
  await store.flush()
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

export function sendMessage(
  sessionId: string,
  queued = false,
  fence = records.get(sessionId)?.lease.runtimeFence ?? 1,
  operationId: string = randomUUID(),
  text?: string
) {
  return structuredAgentSessionMessageSendMutation({
    sessionId,
    clientOperationId: operationId,
    expectedRuntimeFence: fence,
    ...(queued ? { delivery: 'queue-if-active' } : {}),
    body: {
      kind: 'message',
      role: 'user',
      blocks: text === undefined ? ownerMessage.blocks : [{ type: 'text', text }]
    }
  })
}

export function call(
  method: string,
  params: unknown,
  sessionId?: string,
  caller?: RpcCallerIdentity,
  acting?: string,
  originalToken = sessionId ? tokens.get(sessionId) : undefined,
  ingress?: 'window' | 'socket'
) {
  return dispatcher.dispatch(
    {
      id: randomUUID(),
      authToken: 'test',
      method,
      params,
      orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
      orchestrationRequestId: randomUUID(),
      ...(originalToken ? { forkCallerToken: originalToken } : {}),
      ...(acting ? { orchestrationCompatibilityEvidence: { agentSessionId: acting } } : {})
    },
    caller?.kind === 'paired-device'
      ? {
          caller,
          clientKind: 'mobile',
          clientCapabilities: [
            STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY,
            AGENT_SESSION_ACCEPTED_SEND_RUNTIME_CAPABILITY
          ]
        }
      : caller || ingress
        ? {
            caller,
            ...(ingress === 'window'
              ? { localOwnerWindow: true as const, localOwnerComposer: true as const }
              : {}),
            ...(ingress === 'socket' ? { localAgentSocket: true as const } : {})
          }
        : undefined
  )
}

export function assistantAskIpc() {
  const handlers = new Map<string, IpcHandleListener>()
  registerAssistantAskHandlers({ handle: (key, handler) => handlers.set(key, handler) }, runtime)
  return (key: string, main: boolean, params: unknown, trusted = true) => {
    const mainFrame = {}
    const handler = handlers.get(`forkBots:${key}`)
    if (!handler) {
      throw new Error(`Missing handler: ${key}`)
    }
    const id = trusted ? TEST_RENDERER_ID : TEST_RENDERER_ID + 1
    const frames = {
      sender: {
        mainFrame,
        id,
        isDestroyed: () => false,
        getType: () => 'window'
      },
      senderFrame: main ? mainFrame : {}
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: these handlers only compare sender and main frame identity.
    const event = frames as Parameters<IpcHandleListener>[0]
    if (trusted) {
      setTrustedUIRendererWebContentsId(id)
    }
    try {
      const fields = typeof params === 'object' && params !== null ? params : {}
      return handler(
        event,
        key === 'approveAsk' || key === 'declineAsk'
          ? { scope: { hostId: 'local', botId: assistantBotId() }, ...fields }
          : params
      )
    } finally {
      clearTrustedUIRendererWebContentsId(id)
    }
  }
}
