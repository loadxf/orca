// Entry points for verified owner-chat Get Status sweep preview and run workflows.
import {
  STATUS_SWEEP_CHAT_KINDS,
  STATUS_SWEEP_DEFAULT_DORMANT_MS,
  STATUS_SWEEP_DEFAULT_TIMEOUT_MS,
  type ForkStatusSweepChatKind,
  type ForkStatusSweepPreviewChat,
  type ForkStatusSweepPreviewInput,
  type ForkStatusSweepPreviewResult,
  type ForkStatusSweepRunChat,
  type ForkStatusSweepRunInput,
  type ForkStatusSweepRunProgress,
  type ForkStatusSweepRunResult,
  type StatusSweepRpcMethod
} from '../../shared/fork-bots/fork-status-sweep'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { ForkCaller } from './fork-caller'
import { runSweepForChat } from './fork-status-sweep-chat-runner'
import {
  assertStatusSweepAuthorized,
  FORK_STATUS_SWEEP_UNAUTHORIZED,
  runtimeStatusSweepDeps,
  type StatusSweepDeps
} from './fork-status-sweep-deps'
import { buildSweepInventory, summarizeInventory } from './fork-status-sweep-inventory'

export {
  assertStatusSweepAuthorized,
  FORK_STATUS_SWEEP_UNAUTHORIZED,
  runtimeStatusSweepDeps,
  type StatusSweepDeps
}

/** Read-only preview of eligible and skipped chats with zero dispatch or archive side effects. */
export async function previewStatusSweep(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  input: ForkStatusSweepPreviewInput = {},
  deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime)
): Promise<ForkStatusSweepPreviewResult> {
  const method = 'bots.fork.previewStatusSweep'
  const authorized = assertStatusSweepAuthorized(caller, deps, method)
  const host = await deps.ensureHost()
  const cutoffMs = input.dormantMs ?? STATUS_SWEEP_DEFAULT_DORMANT_MS
  const evaluatedAt = deps.now()
  const { candidates, duplicatesCollapsed, unavailableScopes } = await buildSweepInventory({
    caller: authorized,
    input,
    cutoffMs,
    now: evaluatedAt,
    host,
    deps
  })
  const inventory = summarizeInventory(candidates, duplicatesCollapsed)
  const chats: ForkStatusSweepPreviewChat[] = candidates.map((item) => ({
    ...item.base,
    eligible: item.eligible,
    disposition: item.eligible ? 'eligible' : 'skipped',
    ...(item.skipReason ? { skipReason: item.skipReason } : {}),
    reason: item.reason
  }))
  assertStatusSweepAuthorized(caller, deps, method)
  return {
    mode: 'preview',
    evaluatedAt,
    cutoffMs,
    cutoffRule: 'strictly_greater_than',
    caller: authorized,
    inventory,
    chats,
    unavailableScopes
  }
}

export type RunStatusSweepOptions = {
  method?: Extract<StatusSweepRpcMethod, 'bots.fork.runStatusSweep' | 'bots.fork.startStatusSweep'>
  runId?: string
  onProgress?: (progress: ForkStatusSweepRunProgress) => void
}

/** Runs native Get Status (Finalize review + confirmed autoarchive) across eligible dormant chats. */
export async function runStatusSweep(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  input: ForkStatusSweepRunInput = {},
  deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime),
  options?: RunStatusSweepOptions
): Promise<ForkStatusSweepRunResult> {
  const method = options?.method ?? 'bots.fork.runStatusSweep'
  const authorized = assertStatusSweepAuthorized(caller, deps, method)
  const assertAuthority = () => assertStatusSweepAuthorized(caller, deps, method)
  const host = await deps.ensureHost()
  const cutoffMs = input.dormantMs ?? STATUS_SWEEP_DEFAULT_DORMANT_MS
  const timeoutMs = input.timeoutMs ?? STATUS_SWEEP_DEFAULT_TIMEOUT_MS
  const startedAt = deps.now()
  const allowedKinds = new Set<ForkStatusSweepChatKind>(input.kinds ?? STATUS_SWEEP_CHAT_KINDS)

  const { candidates, duplicatesCollapsed, unavailableScopes } = await buildSweepInventory({
    caller: authorized,
    input,
    cutoffMs,
    now: startedAt,
    host,
    deps
  })
  const listed = summarizeInventory(candidates, duplicatesCollapsed)
  options?.onProgress?.({ completed: 0, total: candidates.length, dispatched: 0 })

  const runChats: ForkStatusSweepRunChat[] = []
  let dispatched = 0
  let confirmedAutoarchived = 0
  let reportedOpenWork = 0
  let skipped = 0
  let skippedAtListing = 0
  let skippedAtRecheck = 0
  let skippedBeforeArchive = 0
  let pending = 0
  let failed = 0

  for (const item of candidates) {
    assertAuthority()
    if (!item.eligible || !item.record) {
      skipped += 1
      skippedAtListing += 1
      runChats.push({
        ...item.base,
        outcome: 'skipped',
        ...(item.skipReason ? { skipReason: item.skipReason } : {}),
        reason: item.reason
      })
      options?.onProgress?.({ completed: runChats.length, total: candidates.length, dispatched })
      continue
    }

    const step = await runSweepForChat({
      item,
      caller: authorized,
      allowedKinds,
      cutoffMs,
      timeoutMs,
      host,
      deps,
      assertAuthority
    })
    runChats.push(step.chat)
    if (step.dispatched) {
      dispatched += 1
    }
    switch (step.chat.outcome) {
      case 'confirmed_autoarchived':
        confirmedAutoarchived += 1
        break
      case 'reported_open_work':
        reportedOpenWork += 1
        break
      case 'skipped':
        skipped += 1
        if (step.skipStage === 'before_archive') {
          skippedBeforeArchive += 1
        } else {
          skippedAtRecheck += 1
        }
        break
      case 'pending':
        pending += 1
        break
      case 'failed':
        failed += 1
        break
    }
    options?.onProgress?.({ completed: runChats.length, total: candidates.length, dispatched })
  }

  assertAuthority()
  return {
    mode: 'run',
    ...(options?.runId ? { runId: options.runId } : {}),
    startedAt,
    finishedAt: deps.now(),
    cutoffMs,
    cutoffRule: 'strictly_greater_than',
    caller: authorized,
    inventory: {
      totalSeen: listed.totalSeen,
      botChatsSeen: listed.botChatsSeen,
      agentChatsSeen: listed.agentChatsSeen,
      eligibleAtListing: listed.eligible,
      eligibleBotChatsAtListing: listed.eligibleBotChats,
      eligibleAgentChatsAtListing: listed.eligibleAgentChats,
      skippedAtListing: listed.skipped,
      duplicatesCollapsed: listed.duplicatesCollapsed
    },
    counts: {
      totalAccounted: runChats.length,
      dispatched,
      confirmed_autoarchived: confirmedAutoarchived,
      reported_open_work: reportedOpenWork,
      skipped,
      skippedAtListing,
      skippedAtRecheck,
      skippedBeforeArchive,
      pending,
      failed
    },
    chats: runChats,
    unavailableScopes
  }
}
