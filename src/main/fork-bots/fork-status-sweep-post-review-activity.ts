// Post-review persisted journal activity verification for Get Status sweeps.
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { readAgentJournalTurn } from '../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import type { JournalSqlReads } from '../native-chat/agent-session-journal/journal-sql-reads'
import type { FinishReviewHost, NativeFinishReviewTurn } from './fork-finish-chat'

/** Checks a bound journal reader (safe inside `journal.readInOrder`) for any submission, live
 *  unsettled send, newer turn, or missing/reset epoch after the finish review turn. Fails closed
 *  (`true`) when the review submission itself can no longer be verified in the journal. */
export async function hasPostReviewJournalActivityFromReads(
  reads: Pick<JournalSqlReads, 'submission' | 'input' | 'item'>,
  reviewTurn: NativeFinishReviewTurn
): Promise<boolean> {
  const reviewSubmission = await reads.submission(reviewTurn.clientMessageId)
  if (!reviewSubmission) {
    return true
  }
  const [ordinalRes, countRes, unsettledRes, newestTurnRes] = await Promise.all([
    reads.input({ kind: 'input-ordinal', clientMessageId: reviewTurn.clientMessageId }),
    reads.input({ kind: 'input-count' }),
    reads.input({ kind: 'unsettled-submissions' }),
    reads.input({ kind: 'newest-turn' })
  ])
  if (!Number.isFinite(ordinalRes.ordinal) || countRes.count > ordinalRes.ordinal + 1) {
    return true
  }
  const reviewSequence = reviewSubmission.acceptedSequence ?? reviewSubmission.submittedSequence
  if (reviewSequence !== undefined) {
    const sentAfter = await reads.input({ kind: 'sent-after', sequence: reviewSequence })
    if (sentAfter.answer) {
      return true
    }
  }
  const otherLiveUnsettled = unsettledRes.submissions.some(
    (entry) =>
      entry.clientMessageId !== reviewTurn.clientMessageId &&
      !(entry.dispatchState === 'unknown' && entry.recovered === true)
  )
  if (otherLiveUnsettled) {
    return true
  }
  const newestTurn = newestTurnRes.turn
  if (newestTurn) {
    if (newestTurn.state === 'running') {
      return true
    }
    const reviewOpener = agentJournalSubmissionKey(reviewSubmission.clientMessageId)
    let matchesReviewTurn =
      newestTurn.userItemId === reviewOpener ||
      (reviewSubmission.providerItemId !== null &&
        newestTurn.userItemId === reviewSubmission.providerItemId)
    if (!matchesReviewTurn && reviewSubmission.answeredInTurn?.turnItemId) {
      const answeredItem = await reads.item(reviewSubmission.answeredInTurn.turnItemId)
      const answeredTurn = readAgentJournalTurn(answeredItem?.body)
      matchesReviewTurn = answeredTurn !== null && answeredTurn.turnId === newestTurn.turnId
    }
    if (!matchesReviewTurn) {
      return true
    }
  }
  return false
}

/** Checks persisted journal state after a finish review turn to detect any subsequent user/bot
 *  submission, live unsettled send, newer turn, or missing/reset epoch. Fails closed (`true`) when
 *  the review submission itself can no longer be verified in the journal. */
export async function hasPostReviewJournalActivity(
  host: FinishReviewHost,
  sessionId: string,
  reviewTurn: NativeFinishReviewTurn
): Promise<boolean> {
  return hasPostReviewJournalActivityFromReads(await host.journalReads(sessionId), reviewTurn)
}
