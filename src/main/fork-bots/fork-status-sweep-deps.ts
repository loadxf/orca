// Authorization and runtime dependency wiring for native Get Status sweeps.
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type { Bot } from '../../shared/bot-types'
import { isBotGroupMemberSession } from '../../shared/bots/bot-group'
import { isOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address'
import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import {
  LOCAL_EXECUTION_HOST_ID,
  getRepoExecutionHostId,
  toRuntimeExecutionHostId,
  toSshExecutionHostId
} from '../../shared/execution-host/execution-host'
import type { ForkStatusSweepCallerSummary } from '../../shared/fork-bots/fork-status-sweep'
import { listEnvironments } from '../../shared/remote-runtime/host-store/runtime-environment-store'
import type { BotBackgroundRuns } from '../bots/bot-background-run-records'
import { requireStructuredHost } from '../bots/bot-chat-session'
import { chatIsIdle } from '../external-conversations/external-conversation-chat'
import {
  recordedAssistantChatKind,
  type AssistantChatKind
} from '../fork-assistant/assistant-chat-kind'
import { assistantBotId } from '../fork-assistant/assistant-mark'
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
import { listRegisteredSshTargets } from '../ssh/targets/ssh-target-registry'
import { getWslHostService } from '../wsl/host-lifecycle/wsl-host-service-instance'
import type { ForkCaller } from './fork-caller'
import {
  archiveChatSessionAuthorized,
  readChatArchiveRecord,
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
import { forkBotOfSession } from './fork-session-bot'

export const FORK_STATUS_SWEEP_UNAUTHORIZED = 'fork_status_sweep_unauthorized'

export type SweepBot = Pick<Bot, 'id' | 'name' | 'folderWorkspaceId' | 'chatSessionId'>

export type RemoteHostScopeEntry = {
  hostId: string
  label: string
  kind: 'paired_server' | 'ssh_host' | 'wsl_host' | 'workspace_host'
}

export type RemoteHostScopeListing = {
  hosts: readonly RemoteHostScopeEntry[]
  unavailableReason?: string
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
  isReviewInFlight: (...keys: readonly string[]) => boolean
  acquireReviewSlot: (keys: readonly string[]) => (() => void) | null
  executeReview: (
    host: FinishReviewHost,
    sessionId: string,
    options?: {
      timeoutMs?: number
      now?: () => number
      beforeDispatch?: () => Promise<string | null>
    }
  ) => Promise<NativeFinishReviewExecution>
  archiveChat: (
    sessionId: string,
    chatId: string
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

/** Enumerates configured paired/remote/SSH/WSL hosts outside this single-host local sweep store. */
export async function listConfiguredRemoteHosts(
  runtime: OrcaRuntimeService
): Promise<RemoteHostScopeListing> {
  const hostsById = new Map<string, RemoteHostScopeEntry>()
  const unavailableReasons: string[] = []

  try {
    const userDataPath = getAppEnvironment().getPath('userData')
    const environments = await listEnvironments(userDataPath)
    for (const env of environments) {
      const hostId = toRuntimeExecutionHostId(env.id)
      hostsById.set(hostId, {
        hostId,
        label: env.name || env.id,
        kind: 'paired_server'
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    unavailableReasons.push(`paired environments unavailable (${message})`)
  }

  let orcaStore: ReturnType<OrcaRuntimeService['requireStore']> | null = null
  try {
    orcaStore = runtime.requireStore()
  } catch {
    orcaStore = null
  }

  for (const target of [...listRegisteredSshTargets(), ...(orcaStore?.getSshTargets?.() ?? [])]) {
    const hostId = toSshExecutionHostId(target.id)
    if (!hostsById.has(hostId)) {
      hostsById.set(hostId, {
        hostId,
        label: target.label || target.id,
        kind: 'ssh_host'
      })
    }
  }

  for (const status of getWslHostService()?.getStatuses() ?? []) {
    const hostId = toRuntimeExecutionHostId(status.environmentId)
    if (!hostsById.has(hostId)) {
      hostsById.set(hostId, {
        hostId,
        label: status.distro || status.environmentId,
        kind: 'wsl_host'
      })
    }
  }

  for (const repo of orcaStore?.getRepos?.() ?? []) {
    const hostId = getRepoExecutionHostId(repo)
    if (hostId !== LOCAL_EXECUTION_HOST_ID && !hostsById.has(hostId)) {
      hostsById.set(hostId, { hostId, label: hostId, kind: 'workspace_host' })
    }
  }

  for (const setup of orcaStore?.getProjectHostSetups?.() ?? []) {
    if (setup.hostId !== LOCAL_EXECUTION_HOST_ID && !hostsById.has(setup.hostId)) {
      hostsById.set(setup.hostId, {
        hostId: setup.hostId,
        label: setup.hostId,
        kind: 'workspace_host'
      })
    }
  }

  return {
    hosts: [...hostsById.values()].sort((a, b) => a.hostId.localeCompare(b.hostId)),
    ...(unavailableReasons.length > 0 ? { unavailableReason: unavailableReasons.join('; ') } : {})
  }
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
    isReviewInFlight: (...keys) => isFinishReviewInFlight(...keys),
    acquireReviewSlot: (keys) => acquireFinishReviewSlot(keys),
    executeReview: (host, sessionId, options) =>
      executeNativeFinishReview(host, sessionId, options),
    archiveChat: (sessionId, chatId) =>
      archiveChatSessionAuthorized(runtime, sessionId, {
        store: activeForkStoreOrNull() ?? undefined,
        chatId
      })
  }
}

/** Enforces verified owner-chat parity: direct owner, or the assistant (Willy) inside its verified
 *  Home chat or a recorded `'yours'` chat. Rejects outside chats, workers, other bots, and unverified callers. */
export function assertStatusSweepAuthorized(
  caller: ForkCaller,
  deps: Pick<StatusSweepDeps, 'bots' | 'assistantBotId' | 'assistantChatKind' | 'sessionRecords'>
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
  if (!isHomeChat && recordedKind !== 'yours') {
    throw new Error(
      `${FORK_STATUS_SWEEP_UNAUTHORIZED}: status sweeps require a verified owner chat of the assistant.`
    )
  }
  return {
    kind: 'assistant_owner_chat',
    botId: caller.botId,
    sessionId: caller.sessionId,
    chatId: callerChatId
  }
}
