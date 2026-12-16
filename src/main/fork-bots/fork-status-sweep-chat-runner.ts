// Single-chat execution step for a status sweep: concurrency slot, pre-dispatch recheck,
// native review execution, and handoff to confirmed archive readback.
import type {
  ForkStatusSweepCallerSummary,
  ForkStatusSweepChatBase,
  ForkStatusSweepChatKind,
  ForkStatusSweepRecheck,
  ForkStatusSweepReviewEvidence,
  ForkStatusSweepRunChat,
  ForkStatusSweepSkipReason
} from '../../shared/fork-bots/fork-status-sweep'
import { clearedInto } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { createStructuredSessionReachContext } from '../runtime/orchestration/mailbox/routing/structured-session-mail-address'
import type { FinishReviewHost } from './fork-finish-chat'
import { archiveAfterVerifiedReview } from './fork-status-sweep-archive-step'
import { makeArchiveConfirmation } from './fork-status-sweep-archive-confirmation'
import { buildRootResolver, type StatusSweepDeps } from './fork-status-sweep-deps'
import {
  classifyChatRecord,
  evaluateRecordEligibility,
  isChatArchivedNow,
  recordLastActiveAt,
  type EvaluatedCandidate
} from './fork-status-sweep-eligibility'

export type SweepChatStepResult = {
  chat: ForkStatusSweepRunChat
  dispatched: boolean
  skipStage?: 'recheck' | 'before_archive'
}

export async function runSweepForChat(args: {
  item: EvaluatedCandidate
  caller: ForkStatusSweepCallerSummary
  allowedKinds: ReadonlySet<ForkStatusSweepChatKind>
  cutoffMs: number
  timeoutMs: number
  host: FinishReviewHost | null
  deps: StatusSweepDeps
  assertAuthority: () => void
}): Promise<SweepChatStepResult> {
  const { item, caller, allowedKinds, cutoffMs, timeoutMs, host, deps, assertAuthority } = args
  const { chatId, sessionId } = item.base
  const listingLastActiveAt = item.base.lastActiveAt
  const releaseSlot = deps.acquireReviewSlot([chatId, sessionId])
  if (!releaseSlot) {
    const checkedAt = deps.now()
    return {
      dispatched: false,
      skipStage: 'recheck',
      chat: {
        ...item.base,
        outcome: 'skipped',
        skipReason: 'in_flight_check',
        reason:
          'Skipped before dispatch: another native Get Status / Finalize check is already in flight.',
        recheck: {
          eligibleBeforeDispatch: false,
          checkedAt,
          lastActiveAt: listingLastActiveAt,
          dormantMs:
            listingLastActiveAt === null ? null : Math.max(0, checkedAt - listingLastActiveAt),
          skipReason: 'in_flight_check',
          reason: 'Another native review acquired the chat slot before dispatch.'
        }
      }
    }
  }

  try {
    const recheckAt = deps.now()
    const freshRecords = deps.sessionRecords()
    const freshRecord = freshRecords?.getRecord(sessionId) ?? null
    if (!freshRecords || !freshRecord || clearedInto(freshRecord) !== null || !host) {
      const reason = 'Chat became unavailable or was cleared before dispatch.'
      return {
        dispatched: false,
        skipStage: 'recheck',
        chat: {
          ...item.base,
          outcome: 'skipped',
          skipReason: 'closed_or_unreachable',
          reason,
          recheck: {
            eligibleBeforeDispatch: false,
            checkedAt: recheckAt,
            lastActiveAt: null,
            dormantMs: null,
            skipReason: 'closed_or_unreachable',
            reason
          }
        }
      }
    }

    const freshRootOf = buildRootResolver(freshRecords)
    const freshBase = classifyChatRecord(freshRecord, chatId, deps.bots(), freshRootOf, recheckAt)
    const freshReachContext = createStructuredSessionReachContext(
      freshRecords,
      deps.orchestrationDb()
    )
    const rechecked = await evaluateRecordEligibility({
      record: freshRecord,
      chatId,
      base: freshBase,
      caller,
      allowedKinds,
      cutoffMs,
      now: recheckAt,
      host,
      records: freshRecords,
      reachContext: freshReachContext,
      deps: { ...deps, isReviewInFlight: () => false }
    })

    const activityMoved =
      listingLastActiveAt !== null &&
      freshBase.lastActiveAt !== null &&
      freshBase.lastActiveAt > listingLastActiveAt
    if (!rechecked.eligible || activityMoved) {
      const skipReason: ForkStatusSweepSkipReason =
        activityMoved &&
        (rechecked.eligible ||
          rechecked.skipReason === 'within_dormancy_cutoff' ||
          rechecked.skipReason === 'active_or_busy')
          ? 'concurrent_activity'
          : (rechecked.skipReason ?? 'concurrent_activity')
      const reason =
        skipReason === 'concurrent_activity'
          ? 'Skipped at pre-dispatch recheck: new activity arrived on this chat after initial listing.'
          : `Skipped at pre-dispatch recheck: ${rechecked.reason}`
      return {
        dispatched: false,
        skipStage: 'recheck',
        chat: {
          ...freshBase,
          ...(item.base.requestedId ? { requestedId: item.base.requestedId } : {}),
          outcome: 'skipped',
          skipReason,
          reason,
          recheck: {
            eligibleBeforeDispatch: false,
            checkedAt: recheckAt,
            lastActiveAt: freshBase.lastActiveAt,
            dormantMs: freshBase.dormantMs,
            skipReason,
            reason
          }
        }
      }
    }

    const preDispatchLastActiveAt = rechecked.base.lastActiveAt
    const coordinatorRunBaseline = deps.snapshotCoordinatorRuns(chatId, sessionId)
    const recheckSummary: ForkStatusSweepRecheck = {
      eligibleBeforeDispatch: true,
      checkedAt: recheckAt,
      lastActiveAt: preDispatchLastActiveAt,
      dormantMs: rechecked.base.dormantMs
    }

    const execution = await deps.executeReview(host, sessionId, {
      timeoutMs,
      beforeDispatch: async () => {
        if (isChatArchivedNow(deps, chatId, sessionId)) {
          return 'chat_archived_concurrently: chat was archived before dispatch.'
        }
        const latestRecord = deps.sessionRecords()?.getRecord(sessionId) ?? null
        if (!latestRecord || clearedInto(latestRecord) !== null) {
          return 'chat_unavailable: chat record changed before dispatch.'
        }
        const latestAt = recordLastActiveAt(latestRecord)
        if (
          latestAt === null ||
          (preDispatchLastActiveAt !== null && latestAt > preDispatchLastActiveAt) ||
          !(deps.now() - latestAt > cutoffMs)
        ) {
          return 'concurrent_activity: chat received new activity before review dispatch.'
        }
        const coordinatorRunReason = deps.coordinatorRunBlockReason(
          chatId,
          sessionId,
          coordinatorRunBaseline
        )
        if (coordinatorRunReason) {
          return `coordinator_run_active: ${coordinatorRunReason}`
        }
        if (deps.hasActiveChildWorkers(chatId, sessionId)) {
          return 'concurrent_activity: chat started active child workers before review dispatch.'
        }
        assertAuthority()
        return null
      }
    })
    assertAuthority()

    const entryBase: ForkStatusSweepChatBase = {
      ...rechecked.base,
      ...(item.base.requestedId ? { requestedId: item.base.requestedId } : {})
    }
    const notArchived = () =>
      makeArchiveConfirmation({
        attempted: false,
        confirmed: false,
        archivedAfterReadback: false,
        chatId,
        sessionId,
        archivedAt: null,
        verifiedAt: deps.now()
      })

    if (execution.kind === 'busy') {
      const skipReason: ForkStatusSweepSkipReason = isChatArchivedNow(deps, chatId, sessionId)
        ? 'already_archived'
        : execution.reason.startsWith('coordinator_run_active:')
          ? 'coordinator_run_active'
          : 'concurrent_activity'
      return {
        dispatched: false,
        skipStage: 'recheck',
        chat: {
          ...entryBase,
          outcome: 'skipped',
          skipReason,
          reason: execution.reason,
          recheck: {
            ...recheckSummary,
            eligibleBeforeDispatch: false,
            skipReason,
            reason: execution.reason
          }
        }
      }
    }

    if (execution.kind === 'timed_out') {
      return {
        dispatched: true,
        chat: {
          ...entryBase,
          outcome: 'pending',
          reason: execution.reason,
          recheck: recheckSummary,
          pendingReason: execution.reason,
          archiveConfirmation: notArchived()
        }
      }
    }

    if (execution.kind === 'failed') {
      return {
        dispatched: execution.sent,
        chat: {
          ...entryBase,
          outcome: 'failed',
          reason: execution.message,
          recheck: recheckSummary,
          error: { code: execution.code, message: execution.message },
          archiveConfirmation: notArchived()
        }
      }
    }

    if (execution.verdict.outcome === 'still-open') {
      const reviewEvidence: ForkStatusSweepReviewEvidence = {
        promptKind: 'native_finish_review',
        verdict: 'still_open',
        confirmedNoOpenWork: false,
        reply: execution.reply,
        openItems: execution.verdict.items
      }
      return {
        dispatched: true,
        chat: {
          ...entryBase,
          outcome: 'reported_open_work',
          reason: `Native Get Status reported ${execution.verdict.items.length} open item(s); chat remains unarchived.`,
          recheck: recheckSummary,
          reviewEvidence,
          openItems: execution.verdict.items,
          archiveConfirmation: notArchived()
        }
      }
    }

    const archived = await archiveAfterVerifiedReview({
      entryBase,
      recheckSummary,
      reviewTurn: execution.reviewTurn,
      reply: execution.reply,
      host,
      deps,
      assertAuthority,
      coordinatorRunBaseline
    })
    return { dispatched: true, ...archived }
  } finally {
    releaseSlot()
  }
}
