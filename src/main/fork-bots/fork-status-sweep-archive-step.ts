// Post-review archive confirmation step for Get Status sweeps: verifies review evidence, guards
// against concurrent activity, runs native archive, and confirms archived state via readback.
import { FINISH_REVIEW_PROMPT } from '../../shared/fork-bots/fork-chat-actions'
import type {
  ForkStatusSweepArchiveConfirmation,
  ForkStatusSweepChatBase,
  ForkStatusSweepRecheck,
  ForkStatusSweepReviewEvidence,
  ForkStatusSweepRunChat
} from '../../shared/fork-bots/fork-status-sweep'
import type { FinishReviewHost } from './fork-finish-chat'
import type { StatusSweepDeps } from './fork-status-sweep-deps'
import { isChatArchivedNow } from './fork-status-sweep-eligibility'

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
  preDispatchLastActiveAt: number | null
  reply: string
  host: FinishReviewHost
  deps: StatusSweepDeps
}): Promise<SweepArchiveStepResult> {
  const { entryBase, recheckSummary, preDispatchLastActiveAt, reply, host, deps } = args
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

  if (isChatArchivedNow(deps, chatId, sessionId)) {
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

  const postReviewRecord = deps.sessionRecords()?.getRecord(sessionId) ?? null
  const nonReviewActivityArrived = Boolean(
    postReviewRecord?.lastTurn &&
    postReviewRecord.lastTurn.prompt !== FINISH_REVIEW_PROMPT &&
    preDispatchLastActiveAt !== null &&
    postReviewRecord.lastTurn.at > preDispatchLastActiveAt
  )
  if (
    nonReviewActivityArrived ||
    !deps.isChatIdle(host, sessionId) ||
    (await deps.isChatWorking(host, sessionId)) ||
    (await deps.hasQueuedCards(host, sessionId)) ||
    deps.hasActiveChildWorkers(chatId, sessionId)
  ) {
    return {
      skipStage: 'before_archive',
      chat: {
        ...entryBase,
        outcome: 'skipped',
        skipReason: 'concurrent_activity',
        reason:
          'Skipped archive after review: concurrent activity or queued work arrived while Get Status ran.',
        recheck: recheckSummary,
        reviewEvidence,
        archiveConfirmation: notArchived()
      }
    }
  }

  try {
    await deps.archiveChat(sessionId, chatId)
  } catch (error) {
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
          archivedAfterReadback: readback !== null,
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
  if (!readback) {
    const mismatch =
      'Archive call returned, but post-action archive-state readback did not confirm chat is archived.'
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
          archivedAt: null,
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
