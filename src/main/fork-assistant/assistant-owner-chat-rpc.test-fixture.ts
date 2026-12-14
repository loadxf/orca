import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import type { AgentJournalMessageItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import { agentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { structuredAgentSessionMessageSendMutation } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../shared/orchestration/orchestration-runtime-capabilities'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { journalSubmission, PERSON_SEND } from '../bots/bot-journal-submission.test-fixture'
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
import type { StructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-host'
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

export const WILLY = testOrcaSessionId('willy-owner-chat')
export const FOREMAN = testOrcaSessionId('foreman-owner-chat')
export const OUTSIDE = testOrcaSessionId('willy-outside-chat')
export const WORKER = testOrcaSessionId('willy-project-worker')
export const ASSIGNED = 'project::C:/test/assigned'
export const SIBLING = 'project::C:/test/sibling'
export const WILLY_ID = 'willy'
export const FOREMAN_ID = 'foreman'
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
} = { opener: ownerMessage, prior: false }
let submissions: Map<string, ReturnType<typeof journalSubmission>>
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
  submissions = new Map()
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
  const readRecord = (id: string) => {
    const record = records.get(id)
    return record ? agentSessionConversationView(record) : null
  }
  const allRecords = () => [...records.values()]
  installForkSessionBots({ bots: () => bots, db: () => runtime.getExistingOrchestrationDb() })
  const host = {
    deps: {
      adapter: {},
      store: {
        getConversation: readRecord,
        getRecord: (id: string) => records.get(id) ?? null,
        listConversations: () => allRecords().map(agentSessionConversationView),
        listRecords: allRecords,
        requireWritableRecord: (id: string) => records.get(id)
      }
    },
    reads: { childLaunchPermissionMode: () => undefined },
    sessionAgent: () => 'claude',
    publishBackgroundTasks: async () => {},
    isSessionTabVisible: () => true,
    waitForSendSettlement: async () => undefined,
    send: async (_caller: unknown, params: Parameters<StructuredAgentSessionHost['send']>[1]) => {
      const { sessionId, clientOperationId } = params.envelope
      if (sessionId === WILLY) {
        turn.opener = params.body
      }
      const submission = journalSubmission({
        clientMessageId: clientOperationId,
        providerItemId: sessionId === WILLY ? 'u1' : 'different-opener',
        ...(params.userSend ? PERSON_SEND : {}),
        dispatchState: 'accepted'
      })
      submissions.set(sessionId, submission)
      const opened = records.get(sessionId)
      if (opened) {
        records.set(sessionId, { ...opened, lease: agentSessionLeaseFixture({ sessionId }) })
      }
      return { ok: true, value: { clientMessageId: clientOperationId, submission } }
    },
    captureAgentStartDestination: async (id: string) => readRecord(id),
    appendAgentStart: async (_destination: unknown, message: { body: string }) => {
      cards.push(JSON.stringify(message.body))
    },
    journalReads: async (id: string) => ({
      operationWindow: async () => {
        const items =
          id === WILLY
            ? runningTurnItems(turn.opener)
            : runningTurnItems({ ...ownerMessage, origin: 'connector', typedBy: undefined })
        if (id === WILLY && turn.prior) {
          const previous = items.find((item) => item.body.kind === 'turn')
          if (previous) {
            items.unshift({ ...previous, itemId: 'prior-turn', sequence: 0 })
          }
        }
        if (id === WILLY && turn.steered) {
          items.push({
            itemId: 'steer',
            revision: 1,
            sequence: 3,
            observedAt: 3,
            body: turn.steered,
            turnScope: { kind: 'turn', turnItemId: 't1' }
          })
        }
        return {
          complete: true,
          snapshot: {
            items,
            submissions: [...submissions.entries()].flatMap(([session, submission]) =>
              session === id ? [submission] : []
            )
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
  for (const id of [WILLY, FOREMAN]) {
    const sent = await call('agentSession.send', sendMessage(id), undefined, DESKTOP_RPC_CALLER)
    expect(sent, JSON.stringify(sent)).toMatchObject({ ok: true, result: { ok: true } })
  }
})

afterEach(async () => {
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

function sendMessage(sessionId: string) {
  return structuredAgentSessionMessageSendMutation({
    sessionId,
    clientOperationId: randomUUID(),
    expectedRuntimeFence: 1,
    body: { kind: 'message', role: 'user', blocks: ownerMessage.blocks }
  })
}

export function call(
  method: string,
  params: unknown,
  sessionId?: string,
  caller?: RpcCallerIdentity,
  acting?: string
) {
  return dispatcher.dispatch(
    {
      id: randomUUID(),
      authToken: 'test',
      method,
      params,
      orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
      orchestrationRequestId: randomUUID(),
      ...(sessionId ? { forkCallerToken: tokens.get(sessionId) } : {}),
      ...(acting ? { orchestrationCompatibilityEvidence: { agentSessionId: acting } } : {})
    },
    caller ? { caller } : undefined
  )
}
