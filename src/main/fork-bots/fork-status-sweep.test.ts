import { beforeEach, describe, expect, it } from 'vitest'
import { parseFinishReviewReply } from '../../shared/fork-bots/fork-chat-actions'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { previewStatusSweep, runStatusSweep } from './fork-status-sweep'
import { mockSweepOwnerRequest } from './fork-status-sweep-owner.test-fixture'
import {
  UNUSED_RUNTIME,
  HOUR_MS,
  OWNER_CALLER,
  SWEEP_TEST_NOW,
  WILLY_YOURS_CALLER,
  createSweepFixtureHarness,
  makeSweepFixtureRecord
} from './fork-status-sweep.test-fixture'

beforeEach(mockSweepOwnerRequest)

describe('status sweep run outcomes, confirmation evidence, recheck, deduplication, and concurrency', () => {
  it('classifies confirmed_autoarchived, reported_open_work, skipped, pending, failed, and flags archive readback mismatches', async () => {
    const archiveBotId = 'ccccccc1-1111-4111-8111-111111111111'
    const archiveAgentId = 'ccccccc2-2222-4222-8222-222222222222'
    const openWorkId = 'ccccccc3-3333-4333-8333-333333333333'
    const pendingId = 'ccccccc4-4444-4444-8444-444444444444'
    const failedReviewId = 'ccccccc5-5555-4555-8555-555555555555'
    const mismatchArchiveId = 'ccccccc6-6666-4666-8666-666666666666'
    const missingEvidenceId = 'ccccccc7-7777-4777-8777-777777777777'
    const recentSkippedId = 'ccccccc8-8888-4888-8888-888888888888'

    const dormantAt = SWEEP_TEST_NOW - 16 * HOUR_MS
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: archiveBotId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Bot ready to archive',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: archiveAgentId,
        workspaceId: 'wt-agent-done',
        workspaceKind: 'git-worktree',
        title: 'Agent ready to archive',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: openWorkId,
        workspaceId: 'wt-open-work',
        workspaceKind: 'git-worktree',
        title: 'Agent with open items',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: pendingId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Slow review chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: failedReviewId,
        workspaceId: 'wt-failed',
        workspaceKind: 'git-worktree',
        title: 'Broken review chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: mismatchArchiveId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Archive readback mismatch chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: missingEvidenceId,
        workspaceId: 'wt-missing-evidence',
        workspaceKind: 'git-worktree',
        title: 'Empty complete evidence chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: recentSkippedId,
        workspaceId: 'wt-recent',
        workspaceKind: 'git-worktree',
        title: 'Recent chat skipped',
        lastActiveAt: SWEEP_TEST_NOW - 2 * HOUR_MS
      })
    ])

    h.executeReview.mockImplementation(async (_host, sessionId) => {
      if (sessionId === openWorkId) {
        const reply = 'Still Open\n- Merge PR #42\n- Verify staging logs'
        return {
          kind: 'answered',
          reply,
          verdict: parseFinishReviewReply(reply),
          reviewTurn: h.makeReviewTurn(sessionId)
        }
      }
      if (sessionId === pendingId) {
        return {
          kind: 'timed_out',
          reason: 'finish_timeout: the chat took too long to complete its Finalize review.'
        }
      }
      if (sessionId === failedReviewId) {
        return {
          kind: 'failed',
          code: 'finish_review_failed',
          message: 'finish_review_failed: the Finalize review did not complete cleanly.',
          sent: true
        }
      }
      if (sessionId === missingEvidenceId) {
        return {
          kind: 'answered',
          reply: '   ',
          verdict: { outcome: 'complete' },
          reviewTurn: h.makeReviewTurn(sessionId)
        }
      }
      return {
        kind: 'answered',
        reply: 'ALL_COMPLETE',
        verdict: parseFinishReviewReply('ALL_COMPLETE'),
        reviewTurn: h.makeReviewTurn(sessionId)
      }
    })

    // Simulate archive write returning without persisting in ForkStore for `mismatchArchiveId`.
    h.archiveChat.mockImplementation(async (sessionId, chatId) => {
      const archivedAt = SWEEP_TEST_NOW
      if (chatId !== mismatchArchiveId) {
        h.archives.set(chatId, { archivedAt, sessionId })
      }
      return { sessionId, chatId, archivedAt }
    })

    const preview = await previewStatusSweep(UNUSED_RUNTIME, WILLY_YOURS_CALLER, {}, h.deps)
    const run = await runStatusSweep(UNUSED_RUNTIME, WILLY_YOURS_CALLER, {}, h.deps)

    expect(run.inventory.totalSeen).toBe(preview.inventory.totalSeen)
    expect(run.inventory.eligibleAtListing).toBe(preview.inventory.eligible)
    expect(run.inventory.skippedAtListing).toBe(preview.inventory.skipped)
    expect(run.counts.totalAccounted).toBe(run.inventory.totalSeen)
    expect(
      run.counts.confirmed_autoarchived +
        run.counts.reported_open_work +
        run.counts.skipped +
        run.counts.pending +
        run.counts.failed
    ).toBe(run.counts.totalAccounted)

    expect(run.counts).toMatchObject({
      totalAccounted: 8,
      dispatched: 7,
      confirmed_autoarchived: 2,
      reported_open_work: 1,
      skipped: 1,
      skippedAtListing: 1,
      skippedAtRecheck: 0,
      skippedBeforeArchive: 0,
      pending: 1,
      failed: 3
    })

    const byId = new Map(run.chats.map((chat) => [chat.chatId, chat]))
    expect(byId.get(archiveBotId)).toMatchObject({
      outcome: 'confirmed_autoarchived',
      chatKind: 'bot',
      botName: 'Builder',
      reviewEvidence: {
        promptKind: 'native_finish_review',
        verdict: 'complete',
        confirmedNoOpenWork: true,
        reply: 'ALL_COMPLETE'
      },
      archiveConfirmation: {
        attempted: true,
        confirmed: true,
        archivedAfterReadback: true,
        chatId: archiveBotId
      }
    })
    expect(byId.get(archiveAgentId)).toMatchObject({
      outcome: 'confirmed_autoarchived',
      chatKind: 'agent',
      worktreeId: 'wt-agent-done',
      reviewEvidence: { verdict: 'complete', confirmedNoOpenWork: true },
      archiveConfirmation: { attempted: true, confirmed: true, archivedAfterReadback: true }
    })
    expect(byId.get(openWorkId)).toMatchObject({
      outcome: 'reported_open_work',
      openItems: ['Merge PR #42', 'Verify staging logs'],
      reviewEvidence: { verdict: 'still_open', confirmedNoOpenWork: false },
      archiveConfirmation: { attempted: false, confirmed: false, archivedAfterReadback: false }
    })
    expect(byId.get(pendingId)).toMatchObject({
      outcome: 'pending',
      archiveConfirmation: { attempted: false, confirmed: false, archivedAfterReadback: false }
    })
    expect(byId.get(failedReviewId)).toMatchObject({
      outcome: 'failed',
      error: { code: 'finish_review_failed' }
    })
    expect(byId.get(mismatchArchiveId)).toMatchObject({
      outcome: 'failed',
      error: { code: 'archive_confirmation_mismatch' },
      reviewEvidence: { verdict: 'complete', confirmedNoOpenWork: true },
      archiveConfirmation: {
        attempted: true,
        confirmed: false,
        archivedAfterReadback: false,
        mismatch: expect.stringContaining('readback')
      }
    })
    expect(byId.get(missingEvidenceId)).toMatchObject({
      outcome: 'failed',
      error: { code: 'missing_review_evidence' },
      archiveConfirmation: { attempted: false, confirmed: false, archivedAfterReadback: false }
    })
    expect(byId.get(recentSkippedId)).toMatchObject({
      outcome: 'skipped',
      skipReason: 'within_dormancy_cutoff'
    })
  })

  it('rechecks eligibility before dispatch and prevents archiving when concurrent activity arrives', async () => {
    const firstId = 'ddddddd1-1111-4111-8111-111111111111'
    const becameActiveBeforeRecheckId = 'ddddddd2-2222-4222-8222-222222222222'
    const activeMidReviewId = 'ddddddd3-3333-4333-8333-333333333333'

    const dormantAt = SWEEP_TEST_NOW - 15 * HOUR_MS
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: firstId,
        workspaceId: 'wt-1',
        workspaceKind: 'git-worktree',
        title: 'First chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: becameActiveBeforeRecheckId,
        workspaceId: 'wt-2',
        workspaceKind: 'git-worktree',
        title: 'Woke up before recheck',
        lastActiveAt: dormantAt + 1000
      }),
      makeSweepFixtureRecord({
        sessionId: activeMidReviewId,
        workspaceId: 'wt-3',
        workspaceKind: 'git-worktree',
        title: 'Received user message during review',
        lastActiveAt: dormantAt + 2000
      })
    ])

    h.executeReview.mockImplementation(async (_host, sessionId, options) => {
      const before = await options?.beforeDispatch?.()
      if (before) {
        return { kind: 'busy', reason: before }
      }
      if (sessionId === firstId) {
        h.recordsById.set(
          becameActiveBeforeRecheckId,
          makeSweepFixtureRecord({
            sessionId: becameActiveBeforeRecheckId,
            workspaceId: 'wt-2',
            workspaceKind: 'git-worktree',
            title: 'Woke up before recheck',
            lastActiveAt: SWEEP_TEST_NOW - 1000
          })
        )
      }
      if (sessionId === activeMidReviewId) {
        h.recordsById.set(
          activeMidReviewId,
          makeSweepFixtureRecord({
            sessionId: activeMidReviewId,
            workspaceId: 'wt-3',
            workspaceKind: 'git-worktree',
            title: 'Received user message during review',
            lastActiveAt: SWEEP_TEST_NOW + 500,
            lastPrompt: 'Wait, do not archive yet'
          })
        )
        h.postReviewActivitySessions.add(activeMidReviewId)
      }
      return {
        kind: 'answered',
        reply: 'ALL_COMPLETE',
        verdict: parseFinishReviewReply('ALL_COMPLETE'),
        reviewTurn: h.makeReviewTurn(sessionId)
      }
    })

    const run = await runStatusSweep(UNUSED_RUNTIME, WILLY_YOURS_CALLER, {}, h.deps)

    const byId = new Map(run.chats.map((chat) => [chat.chatId, chat]))
    expect(byId.get(firstId)?.outcome).toBe('confirmed_autoarchived')
    expect(byId.get(becameActiveBeforeRecheckId)).toMatchObject({
      outcome: 'skipped',
      skipReason: 'concurrent_activity',
      recheck: { eligibleBeforeDispatch: false, skipReason: 'concurrent_activity' }
    })
    expect(byId.get(activeMidReviewId)).toMatchObject({
      outcome: 'skipped',
      skipReason: 'concurrent_activity',
      archiveConfirmation: { attempted: false, confirmed: false, archivedAfterReadback: false }
    })
    expect(h.executeReview).toHaveBeenCalledTimes(2)
    expect(h.archiveChat).toHaveBeenCalledTimes(1)
    expect(h.archiveChat).toHaveBeenCalledWith(
      firstId,
      firstId,
      expect.objectContaining({ admitArchive: expect.any(Function) })
    )
    expect(run.counts).toMatchObject({
      confirmed_autoarchived: 1,
      skipped: 2,
      skippedAtRecheck: 1,
      skippedBeforeArchive: 1
    })
  })

  it('deduplicates repeated/lineage-alias targets and prevents overlapping sweeps from double-dispatching', async () => {
    const rootId = 'eeeeeee1-1111-4111-8111-111111111111'
    const clearedSuccessorId = 'eeeeeee2-2222-4222-8222-222222222222'
    const missingId = 'eeeeeee9-9999-4999-8999-999999999999'

    const dormantAt = SWEEP_TEST_NOW - 20 * HOUR_MS
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: rootId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Cleared chat',
        lastActiveAt: dormantAt - 10_000,
        clearedToSessionId: clearedSuccessorId
      }),
      makeSweepFixtureRecord({
        sessionId: clearedSuccessorId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Cleared chat',
        lastActiveAt: dormantAt,
        continuedFromSessionId: rootId
      })
    ])

    let releaseFirstReview!: () => void
    const firstReviewStarted = new Promise<void>((resolve) => {
      h.executeReview.mockImplementationOnce(async () => {
        resolve()
        await new Promise<void>((done) => {
          releaseFirstReview = done
        })
        return {
          kind: 'answered',
          reply: 'ALL_COMPLETE',
          verdict: parseFinishReviewReply('ALL_COMPLETE'),
          reviewTurn: h.makeReviewTurn(clearedSuccessorId)
        }
      })
    })

    const sweep1Promise = runStatusSweep(
      UNUSED_RUNTIME,
      WILLY_YOURS_CALLER,
      { sessionIds: [rootId, clearedSuccessorId, missingId] },
      h.deps
    )
    await firstReviewStarted

    const sweep2 = await runStatusSweep(
      UNUSED_RUNTIME,
      OWNER_CALLER,
      { sessionIds: [clearedSuccessorId] },
      h.deps
    )
    expect(sweep2.chats).toHaveLength(1)
    expect(sweep2.chats[0]).toMatchObject({
      chatId: rootId,
      outcome: 'skipped',
      skipReason: 'in_flight_check'
    })

    releaseFirstReview()
    const sweep1 = await sweep1Promise

    expect(h.executeReview).toHaveBeenCalledTimes(1)
    expect(sweep1.inventory.duplicatesCollapsed).toBe(1)
    expect(sweep1.chats.map((c) => [c.requestedId, c.outcome, c.skipReason])).toEqual([
      [rootId, 'confirmed_autoarchived', undefined],
      [clearedSuccessorId, 'skipped', 'duplicate_target'],
      [missingId, 'skipped', 'closed_or_unreachable']
    ])
    expect(sweep1.unavailableScopes).toContainEqual(
      expect.objectContaining({
        scope: 'unlisted_host_chats',
        code: 'scope_filtered_by_session_ids'
      })
    )
  })
})
