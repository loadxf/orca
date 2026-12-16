import { vi } from 'vitest'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import { normalizePromptField } from '../../shared/agent-status/contracts/agent-status-field-normalization'
import {
  FINISH_REVIEW_PROMPT,
  parseFinishReviewReply
} from '../../shared/fork-bots/fork-chat-actions'
import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { ForkCaller } from './fork-caller'
import type { StoredChatArchive } from './fork-chat-archive'
import {
  acquireFinishReviewSlot,
  isFinishReviewInFlight,
  type FinishReviewHost,
  type NativeFinishReviewTurn
} from './fork-finish-chat'
import {
  coordinatorRunBlockReasonForChat,
  snapshotCoordinatorRunsForChat
} from './fork-status-sweep-coordinator-guard'
import {
  protectedSweepChatReason,
  type RemoteHostScopeListing,
  type StatusSweepDeps
} from './fork-status-sweep-deps'

export const HOUR_MS = 60 * 60 * 1000
export const SWEEP_TEST_NOW = Date.UTC(2026, 11, 15, 12, 0, 0)

export const WILLY_BOT_ID = 'bot-willy'
export const BUILDER_BOT_ID = 'bot-builder'
export const WILLY_HOME_CHAT = '11111111-1111-4111-8111-111111111111'
export const WILLY_YOURS_CHAT = '22222222-2222-4222-8222-222222222222'
export const WILLY_OUTSIDE_CHAT = '33333333-3333-4333-8333-333333333333'
export const WILLY_UNRECORDED_CHAT = '44444444-4444-4444-8444-444444444444'
export const BUILDER_CHAT = '55555555-5555-4555-8555-555555555555'

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: tests pass explicit StatusSweepDeps so runtime is never dereferenced.
export const UNUSED_RUNTIME = {} as OrcaRuntimeService

export const OWNER_CALLER: ForkCaller = { kind: 'owner' }
export const WILLY_YOURS_CALLER: ForkCaller = {
  kind: 'bot',
  botId: WILLY_BOT_ID,
  sessionId: WILLY_YOURS_CHAT,
  agent: false
}
export const WILLY_HOME_CALLER: ForkCaller = {
  kind: 'bot',
  botId: WILLY_BOT_ID,
  sessionId: WILLY_HOME_CHAT,
  agent: false
}

export type SweepFixtureRecordOptions = {
  sessionId: string
  workspaceId: string
  workspaceKind?: 'folder' | 'git-worktree'
  executionHostId?: ExecutionHostId
  title?: string
  provider?: string
  lastActiveAt?: number
  lastPrompt?: string
  neverStarted?: boolean
  clearedToSessionId?: string
  continuedFromSessionId?: string
  conversationNameSource?: 'user'
}

export function makeSweepFixtureRecord(
  opts: SweepFixtureRecordOptions
): AgentSessionConversationView {
  const lastActiveAt = opts.lastActiveAt ?? SWEEP_TEST_NOW - 15 * HOUR_MS
  const neverStarted = opts.neverStarted ?? false
  const record = {
    schemaVersion: 2 as const,
    sessionId: opts.sessionId,
    location: {
      executionHostId: opts.executionHostId ?? LOCAL_EXECUTION_HOST_ID,
      wslDistro: null,
      workspaceId: opts.workspaceId,
      workspaceKind: opts.workspaceKind ?? ('folder' as const)
    },
    provider: opts.provider ?? 'codex',
    providerHandleChain: neverStarted
      ? []
      : [
          {
            linkId: 'l1',
            handle: { provider: 'codex', nativeId: `p-${opts.sessionId}` },
            establishedAt: lastActiveAt
          }
        ],
    accountHome: { kind: 'default' as const },
    ...(opts.title !== undefined ? { conversationName: opts.title } : {}),
    ...(opts.conversationNameSource ? { conversationNameSource: opts.conversationNameSource } : {}),
    ...(neverStarted
      ? {}
      : {
          lastTurn: {
            state: 'settled' as const,
            outcome: 'success' as const,
            at: lastActiveAt,
            prompt: opts.lastPrompt ?? 'Do the task',
            reply: 'Done'
          }
        }),
    ...(opts.clearedToSessionId
      ? {
          conversationCommand: {
            command: 'clear' as const,
            phase: 'committed' as const,
            operationId: `clear-${opts.sessionId}`,
            replacementSessionId: opts.clearedToSessionId,
            startedAt: lastActiveAt,
            updatedAt: lastActiveAt
          }
        }
      : {}),
    ...(opts.continuedFromSessionId
      ? {
          forkedFrom: {
            sessionId: opts.continuedFromSessionId,
            reason: 'clear' as const
          }
        }
      : {}),
    createdAt: lastActiveAt - 60_000,
    updatedAt: lastActiveAt,
    currentFence: 1,
    neverStarted,
    ownerObservation: {
      claimStatus: 'released' as const,
      handoffStage: null,
      handoffOperationId: null,
      ownerProcess: null,
      reservedSpawnToken: null,
      provenHandleLinkId: null,
      leaseDeadlineAt: 0,
      lastRenewedAt: 0,
      deathEvidence: null,
      unreconciled: false
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fixture populates every AgentSessionConversationView field read by status-sweep inventory and lineage helpers.
  return record as unknown as AgentSessionConversationView
}

export function createSweepFixtureHarness(initialRecords: AgentSessionConversationView[] = []) {
  let clock = SWEEP_TEST_NOW
  const recordsById = new Map(initialRecords.map((record) => [record.sessionId, record]))
  const archives = new Map<string, StoredChatArchive>()
  const chatKinds = new Map<string, 'yours' | 'outside'>([
    [WILLY_YOURS_CHAT, 'yours'],
    [WILLY_OUTSIDE_CHAT, 'outside']
  ])
  const workerSessions = new Set<string>()
  const busySessions = new Set<string>()
  const workingSessions = new Set<string>()
  const queuedSessions = new Set<string>()
  const activeWorkerParents = new Set<string>()
  const lookAroundSessions = new Set<string>()
  const protectedSessions = new Map<string, string>()
  const closedTabs = new Set<string>()
  const postReviewActivitySessions = new Set<string>()
  let remoteHostsListing: RemoteHostScopeListing = { hosts: [] }
  let storeAvailable = true
  let hostAvailable = true
  let reviewCounter = 0

  const bots = [
    {
      id: WILLY_BOT_ID,
      name: 'Willy',
      folderWorkspaceId: 'willy-home',
      chatSessionId: WILLY_HOME_CHAT
    },
    {
      id: BUILDER_BOT_ID,
      name: 'Builder',
      folderWorkspaceId: 'builder-home',
      chatSessionId: BUILDER_CHAT
    }
  ]

  const store = {
    getRecord: (id: string) => recordsById.get(id) ?? null,
    listRecords: () => [...recordsById.values()],
    isSessionTabRetired: (id: string) => closedTabs.has(id)
  }

  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fixture host only serves deps.store.getConversation checked by eligibility and review deps.
  const fixtureHost = {
    deps: {
      store: {
        getConversation: (id: string) => (recordsById.has(id) ? { currentFence: 1 } : null)
      }
    }
  } as unknown as FinishReviewHost

  const makeReviewTurn = (sessionId: string, dispatchedAt = clock): NativeFinishReviewTurn => {
    reviewCounter += 1
    const clientMessageId = `review-${sessionId}-${reviewCounter}`
    const existing = recordsById.get(sessionId)
    if (existing) {
      recordsById.set(sessionId, {
        ...existing,
        lastTurn: {
          state: 'settled',
          outcome: 'success',
          at: dispatchedAt,
          prompt: normalizePromptField(FINISH_REVIEW_PROMPT),
          reply: 'ALL_COMPLETE'
        }
      })
    }
    return { clientMessageId }
  }

  const executeReview = vi.fn<StatusSweepDeps['executeReview']>(async (_host, sessionId) => {
    const dispatchedAt = clock
    clock += 1000
    const reviewTurn = makeReviewTurn(sessionId, dispatchedAt)
    return {
      kind: 'answered',
      reply: 'ALL_COMPLETE',
      verdict: parseFinishReviewReply('ALL_COMPLETE'),
      reviewTurn
    }
  })

  const archiveChat = vi.fn<StatusSweepDeps['archiveChat']>(async (sessionId, chatId) => {
    const archivedAt = clock
    archives.set(chatId, { archivedAt, sessionId })
    return { sessionId, chatId, archivedAt }
  })

  const deps: StatusSweepDeps = {
    now: () => clock,
    bots: () => bots,
    assistantBotId: () => WILLY_BOT_ID,
    assistantChatKind: (id) => chatKinds.get(id) ?? null,
    backgroundRuns: {
      botOfLook: (id) => (lookAroundSessions.has(id) ? BUILDER_BOT_ID : null),
      botOfTidyUp: () => null
    },
    orchestrationDb: () => null,
    ensureHost: async () => (hostAvailable ? fixtureHost : null),
    sessionRecords: () => (storeAvailable ? store : null),
    listRemoteHosts: async () => remoteHostsListing,
    readChatArchive: (chatId) => archives.get(chatId) ?? null,
    isWorkerSession: (sessionId, chatId) =>
      workerSessions.has(sessionId) || workerSessions.has(chatId),
    isProtectedChat: (record, chatId) =>
      protectedSessions.get(chatId) ?? protectedSweepChatReason(record, chatId),
    isChatIdle: (_host, sessionId) => !busySessions.has(sessionId),
    isChatWorking: async (_host, sessionId) => workingSessions.has(sessionId),
    hasQueuedCards: async (_host, sessionId) => queuedSessions.has(sessionId),
    hasPostReviewActivity: async (_host, sessionId) => postReviewActivitySessions.has(sessionId),
    hasActiveChildWorkers: (chatId, sessionId) =>
      activeWorkerParents.has(chatId) || activeWorkerParents.has(sessionId),
    coordinatorRunBlockReason: (chatId, sessionId, baseline) =>
      coordinatorRunBlockReasonForChat(deps.orchestrationDb(), chatId, sessionId, baseline),
    snapshotCoordinatorRuns: (chatId, sessionId) =>
      snapshotCoordinatorRunsForChat(deps.orchestrationDb(), chatId, sessionId),
    isReviewInFlight: (...keys) => isFinishReviewInFlight(...keys),
    acquireReviewSlot: (keys) => acquireFinishReviewSlot(keys),
    executeReview,
    archiveChat
  }

  return {
    deps,
    recordsById,
    archives,
    workerSessions,
    busySessions,
    workingSessions,
    queuedSessions,
    activeWorkerParents,
    lookAroundSessions,
    protectedSessions,
    closedTabs,
    postReviewActivitySessions,
    executeReview,
    archiveChat,
    makeReviewTurn,
    setRemoteHostsListing: (listing: RemoteHostScopeListing) => {
      remoteHostsListing = listing
    },
    setClock: (next: number) => {
      clock = next
    },
    setStoreAvailable: (value: boolean) => {
      storeAvailable = value
    },
    setHostAvailable: (value: boolean) => {
      hostAvailable = value
    }
  }
}
