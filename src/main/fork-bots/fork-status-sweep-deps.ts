// Authorization and runtime dependency wiring for native Get Status sweeps.
import type { Bot } from '../../shared/bot-types'
import { isBotGroupMemberSession } from '../../shared/bots/bot-group'
import { isOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address'
import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import type {
  ForkStatusSweepCallerSummary,
  StatusSweepRpcMethod
} from '../../shared/fork-bots/fork-status-sweep'
import type { BotBackgroundRuns } from '../bots/bot-background-run-records'
import { requireStructuredHost } from '../bots/bot-chat-session'
import { chatIsIdle } from '../external-conversations/external-conversation-chat'
import {
  recordedAssistantChatKind,
  type AssistantChatKind
} from '../fork-assistant/assistant-chat-kind'
import { assistantBotId } from '../fork-assistant/assistant-mark'
import { assistantChatTainted } from '../fork-assistant/assistant-always-allow'
import { willyAuthority } from '../fork-assistant/willy-owner-authority'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { createCanonicalOrcaSessionResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import {
  readAgentSessionRecordStore,
  type AgentSessionRecordReader
} from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { resolveStructuredWorkerIdentityForSession } from '../runtime/orchestration/terminal-authority/structured-sessions/structured-worker-authority'
import type { ForkCaller } from './fork-caller'
import type { StructuredAgentSessionCloseWork } from '../native-chat/agent-session-wire/termination/structured-agent-session-close-work'
import {
  archiveChatSessionAuthorized,
  readChatArchiveRecord,
  type ArchiveAdmitVerdict,
  type StoredChatArchive
} from './fork-chat-archive'
import {
  acquireFinishReviewSlot,
  executeNativeFinishReview,
  hasUnsettledQueuedCards,
  isFinishReviewInFlight,
  type FinishReviewHost,
  type NativeFinishReviewExecution,
  type NativeFinishReviewTurn
} from './fork-finish-chat'
import { hasPostReviewJournalActivity } from './fork-status-sweep-post-review-activity'
import {
  coordinatorRunBlockReasonForChat,
  snapshotCoordinatorRunsForChat,
  type CoordinatorRunSnapshot
} from './fork-status-sweep-coordinator-guard'
import {
  listConfiguredRemoteHosts,
  type RemoteHostScopeEntry,
  type RemoteHostScopeListing
} from './fork-status-sweep-remote-hosts'
import { forkBotOfSession } from './fork-session-bot'

export { listConfiguredRemoteHosts, type RemoteHostScopeEntry, type RemoteHostScopeListing }

export const FORK_STATUS_SWEEP_UNAUTHORIZED = 'fork_status_sweep_unauthorized'

export type SweepBot = Pick<Bot, 'id' | 'name' | 'folderWorkspaceId' | 'chatSessionId'>

export type ArchiveChatOptions = {
  admitArchive?: (work: StructuredAgentSessionCloseWork) => Promise<ArchiveAdmitVerdict>
  confirmArchiveCommitInLane?: () => ArchiveAdmitVerdict
}

export type StatusSweepDeps = {
  now: () => number
  bots: () => readonly SweepBot[]
  assistantBotId: () => string | null
  assistantChatKind: (sessionId: string) => AssistantChatKind | null
  backgroundRuns: BotBackgroundRuns
  orchestrationDb: () => OrchestrationDb | null
  ensureHost: () => Promise<FinishReviewHost | null>
  sessionRecords: () => AgentSessionRecordReader | null
  listRemoteHosts: () => Promise<RemoteHostScopeListing>
  readChatArchive: (chatId: string) => StoredChatArchive | null
  isWorkerSession: (sessionId: string, chatId: string) => boolean
  isProtectedChat: (record: AgentSessionConversationView, chatId: string) => string | null
  isChatIdle: (host: FinishReviewHost, sessionId: string) => boolean
  isChatWorking: (host: FinishReviewHost, sessionId: string) => Promise<boolean>
  hasQueuedCards: (host: FinishReviewHost, sessionId: string) => Promise<boolean>
  hasPostReviewActivity: (
    host: FinishReviewHost,
    sessionId: string,
    reviewTurn: NativeFinishReviewTurn
  ) => Promise<boolean>
  hasActiveChildWorkers: (chatId: string, sessionId: string) => boolean
  coordinatorRunBlockReason: (
    chatId: string,
    sessionId: string,
    baseline?: CoordinatorRunSnapshot | null
  ) => string | null
  snapshotCoordinatorRuns: (chatId: string, sessionId: string) => CoordinatorRunSnapshot
  isReviewInFlight: (...keys: readonly string[]) => boolean
  acquireReviewSlot: (keys: readonly string[]) => (() => void) | null
  executeReview: (
    host: FinishReviewHost,
    sessionId: string,
    options?: {
      timeoutMs?: number
      beforeDispatch?: () => Promise<string | null>
    }
  ) => Promise<NativeFinishReviewExecution>
  archiveChat: (
    sessionId: string,
    chatId: string,
    options?: ArchiveChatOptions
  ) => Promise<{ sessionId: string; chatId: string; archivedAt: number }>
}

const ACTIVE_DISPATCH_STATUSES = new Set(['pending', 'dispatched'])

function activeForkStoreOrNull(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

export function buildRootResolver(
  records: AgentSessionRecordReader | null
): (id: string) => string {
  if (!records) {
    return (id) => id
  }
  const canonical = createCanonicalOrcaSessionResolver(records)
  return (id) => (isOrcaSessionId(id) ? canonical(id) : id)
}

/** Protected runtime sessions that live in the record store but are not standalone user chats. */
export function protectedSweepChatReason(
  record: Pick<AgentSessionConversationView, 'sessionId'>,
  chatId: string
): string | null {
  if (isBotGroupMemberSession(record.sessionId) || isBotGroupMemberSession(chatId)) {
    return 'Excluded protected bot group room member session (managed by its group room).'
  }
  return null
}

export function runtimeStatusSweepDeps(runtime: OrcaRuntimeService): StatusSweepDeps {
  return {
    now: () => Date.now(),
    bots: () => runtime.bots.list(),
    assistantBotId: () => assistantBotId(activeForkStoreOrNull()),
    assistantChatKind: (sessionId) => recordedAssistantChatKind(sessionId, activeForkStoreOrNull()),
    backgroundRuns: runtime.lookAround,
    orchestrationDb: () => runtime.getExistingOrchestrationDb(),
    ensureHost: async () => {
      try {
        return await requireStructuredHost(runtime)
      } catch {
        return getStructuredAgentSessionHost()
      }
    },
    sessionRecords: () => readAgentSessionRecordStore(),
    listRemoteHosts: () => listConfiguredRemoteHosts(runtime),
    readChatArchive: (chatId) =>
      readChatArchiveRecord(chatId, activeForkStoreOrNull() ?? undefined),
    isWorkerSession: (sessionId, chatId) => {
      const db = runtime.getExistingOrchestrationDb()
      if (
        resolveStructuredWorkerIdentityForSession(sessionId, db) !== null ||
        (chatId !== sessionId && resolveStructuredWorkerIdentityForSession(chatId, db) !== null)
      ) {
        return true
      }
      return forkBotOfSession(sessionId)?.agent === true || forkBotOfSession(chatId)?.agent === true
    },
    isProtectedChat: (record, chatId) => protectedSweepChatReason(record, chatId),
    isChatIdle: (host, sessionId) => chatIsIdle(host, sessionId),
    isChatWorking: async (host, sessionId) => {
      const work = await host.currentWork(sessionId)
      return Boolean(work && (work.working() || work.owesAnySend() || work.hasActionablePrompt()))
    },
    hasQueuedCards: (host, sessionId) => hasUnsettledQueuedCards(host, sessionId),
    hasPostReviewActivity: (host, sessionId, reviewTurn) =>
      hasPostReviewJournalActivity(host, sessionId, reviewTurn),
    hasActiveChildWorkers: (chatId, sessionId) => {
      const db = runtime.getExistingOrchestrationDb()
      if (!db) {
        return false
      }
      const sessionIds = chatId === sessionId ? [sessionId] : [chatId, sessionId]
      const paneKeys = sessionIds.map(chatPaneKey)
      return db
        .listDispatchLinksCreatedByAny({ orcaSessionIds: sessionIds, paneKeys })
        .some((link) => ACTIVE_DISPATCH_STATUSES.has(link.status))
    },
    coordinatorRunBlockReason: (chatId, sessionId, baseline) =>
      coordinatorRunBlockReasonForChat(
        runtime.getExistingOrchestrationDb(),
        chatId,
        sessionId,
        baseline
      ),
    snapshotCoordinatorRuns: (chatId, sessionId) =>
      snapshotCoordinatorRunsForChat(runtime.getExistingOrchestrationDb(), chatId, sessionId),
    isReviewInFlight: (...keys) => isFinishReviewInFlight(...keys),
    acquireReviewSlot: (keys) => acquireFinishReviewSlot(keys),
    executeReview: (host, sessionId, options) =>
      executeNativeFinishReview(host, sessionId, options),
    archiveChat: (sessionId, chatId, options) =>
      archiveChatSessionAuthorized(runtime, sessionId, {
        store: activeForkStoreOrNull() ?? undefined,
        chatId,
        ...(options?.admitArchive ? { admitArchive: options.admitArchive } : {}),
        ...(options?.confirmArchiveCommitInLane
          ? { confirmArchiveCommitInLane: options.confirmArchiveCommitInLane }
          : {})
      })
  }
}

/** Willy needs both an eligible chat and current, non-delegated authority for this route. */
export function assertStatusSweepAuthorized(
  caller: ForkCaller,
  deps: Pick<StatusSweepDeps, 'bots' | 'assistantBotId' | 'assistantChatKind' | 'sessionRecords'>,
  method: StatusSweepRpcMethod
): ForkStatusSweepCallerSummary {
  if (caller.kind === 'owner') {
    return { kind: 'owner', botId: null, sessionId: null, chatId: null }
  }
  if (caller.kind !== 'bot') {
    throw new Error(
      `${FORK_STATUS_SWEEP_UNAUTHORIZED}: only the owner or the assistant in a verified owner chat may run status sweeps.`
    )
  }
  if (caller.agent) {
    throw new Error(
      `${FORK_STATUS_SWEEP_UNAUTHORIZED}: worker chats cannot run status sweeps; invoke this from a verified owner chat.`
    )
  }
  const assistantId = deps.assistantBotId()
  if (!assistantId || caller.botId !== assistantId) {
    throw new Error(
      `${FORK_STATUS_SWEEP_UNAUTHORIZED}: only the owner or the assistant in a verified owner chat may run status sweeps.`
    )
  }
  const rootOf = buildRootResolver(deps.sessionRecords())
  const callerChatId = rootOf(caller.sessionId)
  const assistant = deps.bots().find((bot) => bot.id === assistantId)
  const homeRoot = assistant?.chatSessionId ? rootOf(assistant.chatSessionId) : null
  const isHomeChat =
    homeRoot !== null &&
    (callerChatId === homeRoot || caller.sessionId === assistant?.chatSessionId)
  const recordedKind = deps.assistantChatKind(caller.sessionId)
  if (recordedKind === 'outside' || (!isHomeChat && recordedKind !== 'yours')) {
    throw new Error(
      `${FORK_STATUS_SWEEP_UNAUTHORIZED}: status sweeps require a verified owner chat of the assistant.`
    )
  }
  if (willyAuthority(caller, method)?.grantId !== null || assistantChatTainted(caller.sessionId)) {
    throw new Error(
      `${FORK_STATUS_SWEEP_UNAUTHORIZED}: status sweeps require Willy’s current verified local owner request in an untainted chat.`
    )
  }
  return {
    kind: 'assistant_owner_chat',
    botId: caller.botId,
    sessionId: caller.sessionId,
    chatId: callerChatId
  }
}
