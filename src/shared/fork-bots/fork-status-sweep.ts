import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** Strictly more than 12 hours dormant (`dormantMs > STATUS_SWEEP_DEFAULT_DORMANT_MS`). */
export const STATUS_SWEEP_DEFAULT_DORMANT_MS = 12 * 60 * 60 * 1000
export const STATUS_SWEEP_DEFAULT_TIMEOUT_MS = 180_000
export const STATUS_SWEEP_MAX_TIMEOUT_MS = 15 * 60 * 1000
export const STATUS_SWEEP_MAX_DORMANT_MS = 365 * 24 * 60 * 60 * 1000
export const STATUS_SWEEP_MAX_WAIT_MS = 30_000

export const STATUS_SWEEP_CHAT_KINDS = ['bot', 'agent'] as const
export type ForkStatusSweepChatKind = (typeof STATUS_SWEEP_CHAT_KINDS)[number]

export const ForkStatusSweepPreviewParams = lazyZodSchema(() =>
  z.object({
    sessionIds: z.array(z.string().min(1).max(128)).max(500).optional(),
    kinds: z.array(z.enum(STATUS_SWEEP_CHAT_KINDS)).min(1).max(2).optional(),
    dormantMs: z.number().int().positive().max(STATUS_SWEEP_MAX_DORMANT_MS).optional()
  })
)

export type ForkStatusSweepPreviewInput = z.infer<typeof ForkStatusSweepPreviewParams>

export const ForkStatusSweepRunParams = lazyZodSchema(() =>
  z.object({
    sessionIds: z.array(z.string().min(1).max(128)).max(500).optional(),
    kinds: z.array(z.enum(STATUS_SWEEP_CHAT_KINDS)).min(1).max(2).optional(),
    dormantMs: z.number().int().positive().max(STATUS_SWEEP_MAX_DORMANT_MS).optional(),
    timeoutMs: z.number().int().positive().max(STATUS_SWEEP_MAX_TIMEOUT_MS).optional()
  })
)

export type ForkStatusSweepRunInput = z.infer<typeof ForkStatusSweepRunParams>

export const ForkStatusSweepStatusParams = lazyZodSchema(() =>
  z.object({
    runId: z.string().min(1).max(128).optional(),
    afterRevision: z.number().int().nonnegative().optional(),
    waitMs: z.number().int().nonnegative().max(STATUS_SWEEP_MAX_WAIT_MS).optional()
  })
)

export type ForkStatusSweepStatusInput = z.infer<typeof ForkStatusSweepStatusParams>

export type ForkStatusSweepCallerSummary = {
  kind: 'owner' | 'assistant_owner_chat'
  botId: string | null
  sessionId: string | null
  chatId: string | null
}

export type ForkStatusSweepOutcome =
  | 'confirmed_autoarchived'
  | 'reported_open_work'
  | 'skipped'
  | 'pending'
  | 'failed'

export type ForkStatusSweepSkipReason =
  | 'already_archived'
  | 'within_dormancy_cutoff'
  | 'missing_activity_timestamp'
  | 'active_or_busy'
  | 'coordinator_run_active'
  | 'caller_chat'
  | 'worker_chat'
  | 'background_run'
  | 'empty_chat'
  | 'closed_or_unreachable'
  | 'other_host'
  | 'duplicate_target'
  | 'in_flight_check'
  | 'concurrent_activity'
  | 'kind_excluded'
  | 'protected_chat'

export type ForkStatusSweepUnavailableScope = {
  scope: string
  code: string
  reason: string
}

export type ForkStatusSweepReviewEvidence = {
  promptKind: 'native_finish_review'
  verdict: 'complete' | 'still_open'
  confirmedNoOpenWork: boolean
  reply: string
  openItems?: string[]
}

export type ForkStatusSweepArchiveConfirmation = {
  attempted: boolean
  confirmed: boolean
  archivedAfterReadback: boolean
  chatId: string
  sessionId: string
  archivedAt: number | null
  verifiedAt: number
  mismatch?: string
}

export type ForkStatusSweepRecheck = {
  eligibleBeforeDispatch: boolean
  checkedAt: number
  lastActiveAt: number | null
  dormantMs: number | null
  skipReason?: ForkStatusSweepSkipReason
  reason?: string
}

export type ForkStatusSweepError = {
  code: string
  message: string
}

export type ForkStatusSweepChatBase = {
  chatId: string
  sessionId: string
  chatKind: ForkStatusSweepChatKind
  title: string
  botId: string | null
  botName: string | null
  isHomeChat: boolean
  workspaceId: string | null
  worktreeId: string | null
  provider: string | null
  lastActiveAt: number | null
  dormantMs: number | null
  requestedId?: string
}

export type ForkStatusSweepPreviewChat = ForkStatusSweepChatBase & {
  eligible: boolean
  disposition: 'eligible' | 'skipped'
  skipReason?: ForkStatusSweepSkipReason
  reason: string
}

export type ForkStatusSweepRunChat = ForkStatusSweepChatBase & {
  outcome: ForkStatusSweepOutcome
  skipReason?: ForkStatusSweepSkipReason
  reason: string
  recheck?: ForkStatusSweepRecheck
  reviewEvidence?: ForkStatusSweepReviewEvidence
  archiveConfirmation?: ForkStatusSweepArchiveConfirmation
  openItems?: string[]
  pendingReason?: string
  error?: ForkStatusSweepError
}

export type ForkStatusSweepPreviewInventory = {
  totalSeen: number
  botChatsSeen: number
  agentChatsSeen: number
  eligible: number
  eligibleBotChats: number
  eligibleAgentChats: number
  skipped: number
  duplicatesCollapsed: number
}

export type ForkStatusSweepPreviewResult = {
  mode: 'preview'
  evaluatedAt: number
  cutoffMs: number
  cutoffRule: 'strictly_greater_than'
  caller: ForkStatusSweepCallerSummary
  inventory: ForkStatusSweepPreviewInventory
  chats: ForkStatusSweepPreviewChat[]
  unavailableScopes: ForkStatusSweepUnavailableScope[]
}

export type ForkStatusSweepRunInventory = {
  totalSeen: number
  botChatsSeen: number
  agentChatsSeen: number
  eligibleAtListing: number
  eligibleBotChatsAtListing: number
  eligibleAgentChatsAtListing: number
  skippedAtListing: number
  duplicatesCollapsed: number
}

export type ForkStatusSweepRunCounts = {
  totalAccounted: number
  dispatched: number
  confirmed_autoarchived: number
  reported_open_work: number
  skipped: number
  skippedAtListing: number
  skippedAtRecheck: number
  skippedBeforeArchive: number
  pending: number
  failed: number
}

export type ForkStatusSweepRunResult = {
  mode: 'run'
  runId?: string
  startedAt: number
  finishedAt: number
  cutoffMs: number
  cutoffRule: 'strictly_greater_than'
  caller: ForkStatusSweepCallerSummary
  inventory: ForkStatusSweepRunInventory
  counts: ForkStatusSweepRunCounts
  chats: ForkStatusSweepRunChat[]
  unavailableScopes: ForkStatusSweepUnavailableScope[]
}

export type ForkStatusSweepRunStatus = 'running' | 'completed' | 'failed'

export type ForkStatusSweepRunProgress = {
  completed: number
  total: number | null
  dispatched: number
}

export type ForkStatusSweepRunState = {
  runId: string
  status: ForkStatusSweepRunStatus
  revision: number
  startedAt: number
  finishedAt: number | null
  caller: ForkStatusSweepCallerSummary
  progress: ForkStatusSweepRunProgress
  result?: ForkStatusSweepRunResult
  error?: ForkStatusSweepError
}
export const STATUS_SWEEP_RPC_METHODS = [
  'bots.fork.previewStatusSweep',
  'bots.fork.runStatusSweep',
  'bots.fork.startStatusSweep',
  'bots.fork.statusSweepStatus'
] as const

export type StatusSweepRpcMethod = (typeof STATUS_SWEEP_RPC_METHODS)[number]

const statusSweepRpcMethods: ReadonlySet<string> = new Set(STATUS_SWEEP_RPC_METHODS)

export function isStatusSweepRpcMethod(method: string): method is StatusSweepRpcMethod {
  return statusSweepRpcMethods.has(method)
}
