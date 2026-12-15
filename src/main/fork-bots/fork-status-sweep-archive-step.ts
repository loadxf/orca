// Post-review archive confirmation step for Get Status sweeps: verifies review evidence, guards
// against concurrent activity, runs native archive, and confirms archived state via readback.
import type {
  ForkStatusSweepArchiveConfirmation,
  ForkStatusSweepChatBase,
  ForkStatusSweepRecheck,
  ForkStatusSweepReviewEvidence,
  ForkStatusSweepRunChat
} from '../../shared/fork-bots/fork-status-sweep'
import type { StructuredAgentSessionCloseWork } from '../native-chat/agent-session-wire/termination/structured-agent-session-close-work'
import { clearedInto } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { ArchiveAbortedByActivityError, type ArchiveAdmitVerdict } from './fork-chat-archive'
import {
  hasUnsettledQueuedCardsFromReads,
  type FinishReviewHost,
  type NativeFinishReviewTurn
} from './fork-finish-chat'
import type { StatusSweepDeps } from './fork-status-sweep-deps'
import type { CoordinatorRunSnapshot } from './fork-status-sweep-coordinator-guard'
import { isChatArchivedNow } from './fork-status-sweep-eligibility'
import { hasPostReviewJournalActivityFromReads } from './fork-status-sweep-post-review-activity'

export type SweepArchiveStepResult = {
  chat: ForkStatusSweepRunChat
  skipStage?: 'before_archive'
}

export function makeArchiveConfirmation(args: {
  attempted: boolean
  confirmed: boolean
  archivedAfterReadback: boolean
  chatId: string
  sessionId: string
  archivedAt: number | null
  verifiedAt: number
  mismatch?: string
}): ForkStatusSweepArchiveConfirmation {
  return {
    attempted: args.attempted,
    confirmed: args.confirmed,
    archivedAfterReadback: args.archivedAfterReadback,
    chatId: args.chatId,
    sessionId: args.sessionId,
    archivedAt: args.archivedAt,
    verifiedAt: args.verifiedAt,
    ...(args.mismatch ? { mismatch: args.mismatch } : {})
  }
}

export async function archiveAfterVerifiedReview(args: {
  entryBase: ForkStatusSweepChatBase
  recheckSummary: ForkStatusSweepRecheck
  reviewTurn: NativeFinishReviewTurn
  reply: string
  host: FinishReviewHost
  deps: StatusSweepDeps
  coordinatorRunBaseline?: CoordinatorRunSnapshot | null
}): Promise<SweepArchiveStepResult> {
  const { entryBase, recheckSummary, reviewTurn, reply, host, deps, coordinatorRunBaseline } = args
  const { chatId, sessionId } = entryBase
  const notArchived = (mismatch?: string) =>
    makeArchiveConfirmation({
      attempted: false,
      confirmed: false,
      archivedAfterReadback: false,
      chatId,
      sessionId,
      archivedAt: null,
      verifiedAt: deps.now(),
      ...(mismatch ? { mismatch } : {})
    })

  if (reply.trim().length === 0) {
    const mismatch = 'Native review returned complete verdict without non-empty reply evidence.'
    return {
      chat: {
        ...entryBase,
        outcome: 'failed',
        reason: mismatch,
        recheck: recheckSummary,
        error: { code: 'missing_review_evidence', message: mismatch },
        archiveConfirmation: notArchived(mismatch)
      }
    }
  }

  const reviewEvidence: ForkStatusSweepReviewEvidence = {
    promptKind: 'native_finish_review',
    verdict: 'complete',
    confirmedNoOpenWork: true,
    reply
  }

  const alreadyArchivedStep = (): SweepArchiveStepResult => {
    const existingArchive = deps.readChatArchive(chatId)
    return {
      skipStage: 'before_archive',
      chat: {
        ...entryBase,
        outcome: 'skipped',
        skipReason: 'already_archived',
        reason: 'Chat was already archived before sweep archive step.',
        recheck: recheckSummary,
        reviewEvidence,
        archiveConfirmation: makeArchiveConfirmation({
          attempted: false,
          confirmed: false,
          archivedAfterReadback: existingArchive !== null,
          chatId,
          sessionId,
          archivedAt: existingArchive?.archivedAt ?? null,
          verifiedAt: deps.now()
        })
      }
    }
  }

  if (isChatArchivedNow(deps, chatId, sessionId)) {
    return alreadyArchivedStep()
  }

  const skipBeforeArchive = (
    skipReason: 'coordinator_run_active' | 'concurrent_activity',
    reason: string
  ): SweepArchiveStepResult => ({
    skipStage: 'before_archive',
    chat: {
      ...entryBase,
      outcome: 'skipped',
      skipReason,
      reason,
      recheck: recheckSummary,
      reviewEvidence,
      archiveConfirmation: notArchived()
    }
  })

  const postReviewCoordinatorReason = deps.coordinatorRunBlockReason(
    chatId,
    sessionId,
    coordinatorRunBaseline
  )
  if (postReviewCoordinatorReason) {
    return skipBeforeArchive(
      'coordinator_run_active',
      `Skipped archive after review: ${postReviewCoordinatorReason}`
    )
  }

  const postReviewRecord = deps.sessionRecords()?.getRecord(sessionId) ?? null
  const recordMissingOrCleared = !postReviewRecord || clearedInto(postReviewRecord) !== null
  const nonReviewActivityArrived =
    recordMissingOrCleared || (await deps.hasPostReviewActivity(host, sessionId, reviewTurn))
  if (
    nonReviewActivityArrived ||
    !deps.isChatIdle(host, sessionId) ||
    (await deps.isChatWorking(host, sessionId)) ||
    (await deps.hasQueuedCards(host, sessionId)) ||
    deps.hasActiveChildWorkers(chatId, sessionId)
  ) {
    return skipBeforeArchive(
      'concurrent_activity',
      'Skipped archive after review: concurrent activity or queued work arrived while Get Status ran.'
    )
  }

  let inLaneCoordinatorReason: string | null = null
  const evaluateInLaneArchiveAdmission = async (
    work: StructuredAgentSessionCloseWork
  ): Promise<ArchiveAdmitVerdict> => {
    if (isChatArchivedNow(deps, chatId, sessionId)) {
      return 'already_archived'
    }
    const coordinatorReason = deps.coordinatorRunBlockReason(
      chatId,
      sessionId,
      coordinatorRunBaseline
    )
    if (coordinatorReason) {
      inLaneCoordinatorReason = coordinatorReason
      return 'coordinator_run_active'
    }
    if (work.sessionId !== sessionId || work.state !== 'idle' || !work.reads) {
      return 'concurrent_activity'
    }
    const latestRecord = deps.sessionRecords()?.getRecord(sessionId) ?? null
    if (!latestRecord || clearedInto(latestRecord) !== null) {
      return 'concurrent_activity'
    }
    if (
      !deps.isChatIdle(host, sessionId) ||
      (await hasPostReviewJournalActivityFromReads(work.reads, reviewTurn)) ||
      (await hasUnsettledQueuedCardsFromReads(work.reads)) ||
      deps.hasActiveChildWorkers(chatId, sessionId)
    ) {
      return 'concurrent_activity'
    }
    return 'admit'
  }

  const confirmArchiveCommitInLane = (): ArchiveAdmitVerdict => {
    if (isChatArchivedNow(deps, chatId, sessionId)) {
      return 'already_archived'
    }
    const coordinatorReason = deps.coordinatorRunBlockReason(
      chatId,
      sessionId,
      coordinatorRunBaseline
    )
    if (coordinatorReason) {
      inLaneCoordinatorReason = coordinatorReason
      return 'coordinator_run_active'
    }
    return deps.hasActiveChildWorkers(chatId, sessionId) ? 'concurrent_activity' : 'admit'
  }

  let archived: { sessionId: string; chatId: string; archivedAt: number }
  try {
    archived = await deps.archiveChat(sessionId, chatId, {
      admitArchive: evaluateInLaneArchiveAdmission,
      confirmArchiveCommitInLane
    })
  } catch (error) {
    if (error instanceof ArchiveAbortedByActivityError) {
      if (error.skipReason === 'already_archived') {
        return alreadyArchivedStep()
      }
      if (error.skipReason === 'coordinator_run_active') {
        return skipBeforeArchive(
          'coordinator_run_active',
          `Skipped archive after review: ${inLaneCoordinatorReason ?? error.message}`
        )
      }
      return skipBeforeArchive(
        'concurrent_activity',
        'Skipped archive after review: concurrent activity or queued work arrived before archive committed.'
      )
    }
    const message = error instanceof Error ? error.message : String(error)
    const readback = deps.readChatArchive(chatId)
    return {
      chat: {
        ...entryBase,
        outcome: 'failed',
        reason: `Archive failed after clean Get Status verdict: ${message}`,
        recheck: recheckSummary,
        reviewEvidence,
        error: { code: 'archive_failed', message },
        archiveConfirmation: makeArchiveConfirmation({
          attempted: true,
          confirmed: false,
          archivedAfterReadback: readback !== null && readback.sessionId === sessionId,
          chatId,
          sessionId,
          archivedAt: readback?.archivedAt ?? null,
          verifiedAt: deps.now(),
          mismatch: `Archive threw an error (${message}).`
        })
      }
    }
  }

  const verifiedAt = deps.now()
  const readback = deps.readChatArchive(chatId)
  const readbackMatches =
    readback !== null &&
    archived.sessionId === sessionId &&
    archived.chatId === chatId &&
    readback.sessionId === sessionId &&
    readback.archivedAt === archived.archivedAt
  if (!readbackMatches) {
    const mismatch = !readback
      ? 'Archive call returned, but post-action archive-state readback did not confirm chat is archived.'
      : `Archive readback mismatch: expected sessionId=${sessionId} chatId=${chatId} archivedAt=${archived.archivedAt}, got sessionId=${readback.sessionId} archivedAt=${readback.archivedAt} (returned chatId=${archived.chatId} sessionId=${archived.sessionId}).`
    return {
      chat: {
        ...entryBase,
        outcome: 'failed',
        reason: mismatch,
        recheck: recheckSummary,
        reviewEvidence,
        error: { code: 'archive_confirmation_mismatch', message: mismatch },
        archiveConfirmation: makeArchiveConfirmation({
          attempted: true,
          confirmed: false,
          archivedAfterReadback: false,
          chatId,
          sessionId,
          archivedAt: readback?.archivedAt ?? null,
          verifiedAt,
          mismatch
        })
      }
    }
  }

  return {
    chat: {
      ...entryBase,
      outcome: 'confirmed_autoarchived',
      reason:
        'Native Get Status confirmed no open work and post-action readback confirmed archive.',
      recheck: recheckSummary,
      reviewEvidence,
      archiveConfirmation: makeArchiveConfirmation({
        attempted: true,
        confirmed: true,
        archivedAfterReadback: true,
        chatId,
        sessionId,
        archivedAt: readback.archivedAt,
        verifiedAt
      })
    }
  }
}
