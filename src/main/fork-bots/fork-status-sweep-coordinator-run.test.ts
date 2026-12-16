// Real-runtime coordinator Run safety tests for Get Status sweeps (F1 / E4) and native archive reversibility.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId,
  type OrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import { codexProviderHandle } from '../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import {
  FINISH_REVIEW_PROMPT,
  parseFinishReviewReply
} from '../../shared/fork-bots/fork-chat-actions'
import * as forkStoreModule from '../fork-store/fork-store'
import { ForkStore } from '../fork-store/fork-store'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import {
  hostTestAttachParams,
  hostTestOperationId
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  REST_TEST_CALLER,
  createRestTestRig,
  type RestTestRig
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-rest-test-rig.test-fixture'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import '../runtime/orchestration/db/contract-constants'
import '../runtime/orchestration/db/dispatch-row-writer'
import '../runtime/orchestration/db/messages/mailbox-routing-page'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { structuredMailboxCustody } from '../runtime/orchestration/mailbox/routing/structured-session-mail-target'
import { OrchestrationStructuredMailboxPointerDelivery } from '../runtime/orchestration/mailbox/structured-pointer/structured-mailbox-pointer-delivery'
import { createStructuredMailboxPointerHost } from '../runtime/orchestration/mailbox/structured-pointer/structured-mailbox-pointer-host'
import { forkCallerTokens } from './fork-caller-tokens'
import {
  archiveChatSessionAuthorized,
  isChatArchived,
  readChatArchiveRecord,
  unarchiveChatRecord
} from './fork-chat-archive'
import { previewStatusSweep, runStatusSweep } from './fork-status-sweep'
import { archiveAfterVerifiedReview } from './fork-status-sweep-archive-step'
import { runtimeStatusSweepDeps } from './fork-status-sweep-deps'
import { HOUR_MS, OWNER_CALLER, SWEEP_TEST_NOW } from './fork-status-sweep.test-fixture'

function orcaId(value: string): OrcaSessionId {
  if (!isOrcaSessionId(value)) {
    throw new Error(`Expected OrcaSessionId, got ${value}`)
  }
  return value
}

const COORD_ACTIVE_DIRECT = orcaId('10000001-1111-4111-8111-111111111111')
const COORD_ACTIVE_REBOUND = orcaId('10000002-1111-4111-8111-111111111111')
const COORD_UNREAD_REPORTS = orcaId('10000003-1111-4111-8111-111111111111')
const COORD_PENDING_ASK = orcaId('10000004-1111-4111-8111-111111111111')
const COORD_PENDING_GATE = orcaId('10000005-1111-4111-8111-111111111111')
const COORD_UNFINISHED_TASK = orcaId('10000006-1111-4111-8111-111111111111')
const COORD_OPEN_EMPTY_RUN = orcaId('10000007-1111-4111-8111-111111111111')
const COORD_SETTLED_CONTROL = orcaId('10000008-1111-4111-8111-111111111111')
const PRIOR_COORDINATOR = orcaId('10000009-1111-4111-8111-111111111111')
const RACE_TARGET_IN_LANE = orcaId('10000010-1111-4111-8111-111111111111')
const RACE_TARGET_POST_STOP = orcaId('10000011-1111-4111-8111-111111111111')
const NATIVE_COORD = orcaId('10000012-1111-4111-8111-111111111111')
const NATIVE_WORKER = orcaId('10000013-1111-4111-8111-111111111111')

function configureMultiSessionAcquire(
  rig: RestTestRig,
  threadsBySession: Map<string, string>
): void {
  let gen = 0
  rig.adapter.acquire.mockImplementation(async ({ identity, fence, spawnToken }) => {
    const sessionId = identity.sessionId
    const threadId =
      threadsBySession.get(sessionId) ?? `019fd532-7c11-7a90-b6de-${sessionId.slice(-12)}`
    const id = ++gen
    return {
      acquisitionGeneration: `coord-gen-${id}`,
      process: { hostId: 'local', pid: 4242, processStartTimeMs: 1_700_000_000_000, spawnToken },
      link: {
        linkId: `link-${id}`,
        handle: codexProviderHandle(threadId),
        origin: rig.store.getRecord(sessionId)?.providerHandleChain.length
          ? ('resumed' as const)
          : ('created' as const),
        mintedAtFence: fence,
        observedAt: rig.clock.now
      }
    }
  })
}

async function attachDormantSession(
  rig: RestTestRig,
  sessionId: OrcaSessionId,
  threadSuffix: string,
  threadsBySession: Map<string, string>,
  dormantHours = 24
): Promise<{ fence: number; threadId: string }> {
  const threadId = `019fd532-7c11-7a90-b6de-${threadSuffix.padStart(12, '0')}`
  threadsBySession.set(sessionId, threadId)
  const attached = await rig.host.attach(
    REST_TEST_CALLER,
    hostTestAttachParams(null, {
      envelope: {
        sessionId,
        clientOperationId: hostTestOperationId(),
        expectedRuntimeFence: null,
        payloadFingerprint: '0'.repeat(64)
      },
      providerHandle: { kind: 'codex', threadId }
    })
  )
  if (!attached.ok) {
    throw new Error(`attach refused for ${sessionId}: ${attached.refusal.code}`)
  }
  await rig.store.setSessionTabVisibility(sessionId, true)
  const activeAt = SWEEP_TEST_NOW - dormantHours * HOUR_MS
  await rig.store.updateRecord(sessionId, {
    kind: 'last-turn',
    lastTurn: {
      state: 'settled',
      outcome: 'success',
      at: activeAt,
      prompt: 'Coordinate work',
      reply: 'Done'
    }
  })
  return { fence: attached.fence, threadId }
}

async function seedCompletedReview(
  rig: RestTestRig,
  sessionId: string,
  threadId: string,
  fence: number
): Promise<string> {
  const reviewClientId = `review-${sessionId}`
  const conversation = await rig.host.conversation(sessionId)
  const reviewBody = {
    kind: 'message' as const,
    role: 'user' as const,
    blocks: [{ type: 'text' as const, text: FINISH_REVIEW_PROMPT }],
    origin: 'card-answer' as const
  }
  await conversation.journal.appendSubmission({
    clientMessageId: reviewClientId,
    fence,
    origin: 'host',
    body: reviewBody,
    payloadFingerprint: agentSessionSendBodyFingerprint(sessionId, reviewBody)
  })
  await conversation.journal.resolveDispatch({
    clientMessageId: reviewClientId,
    fence,
    state: 'accepted',
    providerIdentity: { provider: 'codex', threadId, turnId: 'turn-review-1', ordinal: 1 }
  })
  await conversation.journal.appendItem(
    { provider: 'codex', threadId, turnId: 'turn-review-1', ordinal: 0 },
    {
      kind: 'turn',
      turnId: 'turn-review-1',
      state: 'completed',
      outcome: 'success',
      userItemId: `orca:${reviewClientId}`
    },
    { fence, ownerFence: fence, turnScope: { kind: 'thread' } }
  )
  return reviewClientId
}

function makeRuntime(args: {
  db: OrchestrationDb
  onRedrive?: (handle: string) => void
}): OrcaRuntimeService {
  const runtimeStub = {
    bots: {
      list: () => [],
      setChatSession: async () => undefined
    },
    lookAround: {
      botOfLook: () => null,
      botOfTidyUp: () => null
    },
    getExistingOrchestrationDb: () => args.db,
    getOrchestrationDb: () => args.db,
    requireStore: () => ({
      getSettings: () => ({ sshTargets: [] }),
      getSshTargets: () => []
    }),
    getRemoteHostRegistry: () => null,
    currentLocalStructuredSessionPresentation: () => null,
    captureStructuredAgentSessionPresentation: () => ({ raw: null, saved: [] }),
    retireStructuredAgentSessionTabFromSnapshot: () => undefined,
    removeCapturedStructuredSessionSavedTabs: () => undefined,
    ...(args.onRedrive ? { deliverPendingMessagesForHandle: args.onRedrive } : {})
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: runtimeStatusSweepDeps and archiveChatSessionAuthorized only access these runtime methods.
  return runtimeStub as unknown as OrcaRuntimeService
}

describe('coordinator Run safety before Get Status archive (F1 / E4)', () => {
  const rigs: RestTestRig[] = []
  const dbs: OrchestrationDb[] = []

  afterEach(async () => {
    setStructuredAgentSessionHost(null)
    for (const db of dbs.splice(0)) {
      db.close()
    }
    for (const rig of rigs.splice(0)) {
      await rig.dispose()
    }
    vi.restoreAllMocks()
  })

  it('protects coordinator chats across scenarios (a)-(d) using real runtimeStatusSweepDeps and real OrchestrationDb bindings while archiving a settled control without detaching its Run', async () => {
    const forkStore = ForkStore.inMemory()
    vi.spyOn(forkStoreModule, 'getActiveForkStore').mockReturnValue(forkStore)
    const rig = await createRestTestRig({
      idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
      isSessionArchived: (id) => isChatArchived(id, forkStore)
    })
    rigs.push(rig)
    setStructuredAgentSessionHost(rig.host)

    const threads = new Map<string, string>()
    configureMultiSessionAcquire(rig, threads)
    const db = new OrchestrationDb(':memory:')
    dbs.push(db)

    const allCoords = [
      COORD_ACTIVE_DIRECT,
      COORD_ACTIVE_REBOUND,
      COORD_UNREAD_REPORTS,
      COORD_PENDING_ASK,
      COORD_PENDING_GATE,
      COORD_UNFINISHED_TASK,
      COORD_OPEN_EMPTY_RUN,
      COORD_SETTLED_CONTROL
    ] as const
    const attached = new Map<OrcaSessionId, { fence: number; threadId: string }>()
    for (const [idx, sessionId] of allCoords.entries()) {
      attached.set(
        sessionId,
        await attachDormantSession(rig, sessionId, `00000000000${idx + 1}`, threads)
      )
    }

    // (a1) Bound Run with active worker created directly by coordinator chat.
    const runDirect = db.createRun({
      objective: 'Direct active worker',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_ACTIVE_DIRECT
    })
    const taskDirect = db.createTask({ runId: runDirect.id, spec: 'Work A1' })
    db.createDispatchContext({
      taskId: taskDirect.id,
      assigneeHandle: 'term_worker_a1',
      creator: {
        kind: 'terminal',
        handle: formatOrcaSessionAddress(COORD_ACTIVE_DIRECT),
        paneKey: chatPaneKey(COORD_ACTIVE_DIRECT),
        orcaSessionId: COORD_ACTIVE_DIRECT
      },
      maxDepth: 2
    })

    // (a2) Bound Run taken over via bindRun whose active worker was created by a different coordinator.
    const runRebound = db.createRun({
      objective: 'Rebound active worker',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: PRIOR_COORDINATOR
    })
    const taskRebound = db.createTask({ runId: runRebound.id, spec: 'Work A2' })
    db.createDispatchContext({
      taskId: taskRebound.id,
      assigneeHandle: 'term_worker_a2',
      creator: {
        kind: 'terminal',
        handle: formatOrcaSessionAddress(PRIOR_COORDINATOR),
        paneKey: chatPaneKey(PRIOR_COORDINATOR),
        orcaSessionId: PRIOR_COORDINATOR
      },
      maxDepth: 2
    })
    db.bindRun({
      runId: runRebound.id,
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_ACTIVE_REBOUND
    })

    // (b) Bound Run where worker finished, leaving unread worker_done report waiting for coordinator.
    const runUnread = db.createRun({
      objective: 'Finished worker with unread report',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_UNREAD_REPORTS
    })
    const taskUnread = db.createTask({ runId: runUnread.id, spec: 'Work B' })
    const dispatchUnread = db.createDispatchContext({
      taskId: taskUnread.id,
      assigneeHandle: 'term_worker_b',
      creator: {
        kind: 'terminal',
        handle: formatOrcaSessionAddress(COORD_UNREAD_REPORTS),
        paneKey: chatPaneKey(COORD_UNREAD_REPORTS),
        orcaSessionId: COORD_UNREAD_REPORTS
      },
      maxDepth: 2
    })
    db.completeDispatch(dispatchUnread.id)
    db.updateTaskStatus(taskUnread.id, 'completed')
    db.insertMessage({
      from: `dispatch:${dispatchUnread.id}`,
      to: `run:${runUnread.id}`,
      subject: 'Worker done report',
      body: 'Completed Work B',
      type: 'worker_done',
      runId: runUnread.id
    })

    // (c1) Bound Run where worker finished, ask message was read, but question_threads stays pending.
    const runPendingAsk = db.createRun({
      objective: 'Pending worker ask',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_PENDING_ASK
    })
    const taskAsk = db.createTask({ runId: runPendingAsk.id, spec: 'Work C1' })
    const dispatchAsk = db.createDispatchContext({
      taskId: taskAsk.id,
      assigneeHandle: 'term_worker_c1',
      creator: {
        kind: 'terminal',
        handle: formatOrcaSessionAddress(COORD_PENDING_ASK),
        paneKey: chatPaneKey(COORD_PENDING_ASK),
        orcaSessionId: COORD_PENDING_ASK
      },
      maxDepth: 2
    })
    db.completeDispatch(dispatchAsk.id)
    db.updateTaskStatus(taskAsk.id, 'completed')
    const createdAsk = db.createQuestion({
      runId: runPendingAsk.id,
      dispatchId: dispatchAsk.id,
      askerHandle: 'term_worker_c1',
      question: 'Should I proceed with migration?'
    })
    db.markAsReadAndDelivered([createdAsk.message.id], {
      kind: 'session',
      sessionId: COORD_PENDING_ASK
    })

    // (c2) Bound Run with a pending decision gate (createGate completes dispatch & blocks task).
    const runPendingGate = db.createRun({
      objective: 'Pending decision gate',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_PENDING_GATE
    })
    const taskGate = db.createTask({ runId: runPendingGate.id, spec: 'Work C2' })
    db.createGate({
      taskId: taskGate.id,
      question: 'Approve production cutover?',
      options: ['approve', 'abort']
    })

    // (d1) Bound Run with unfinished/pending downstream task after earlier worker completed.
    const runUnfinished = db.createRun({
      objective: 'Continuing Run with ready/pending task',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_UNFINISHED_TASK
    })
    const taskDoneD1 = db.createTask({ runId: runUnfinished.id, spec: 'Phase 1' })
    const dispatchD1 = db.createDispatchContext({
      taskId: taskDoneD1.id,
      assigneeHandle: 'term_worker_d1',
      creator: {
        kind: 'terminal',
        handle: formatOrcaSessionAddress(COORD_UNFINISHED_TASK),
        paneKey: chatPaneKey(COORD_UNFINISHED_TASK),
        orcaSessionId: COORD_UNFINISHED_TASK
      },
      maxDepth: 2
    })
    db.completeDispatch(dispatchD1.id)
    db.updateTaskStatus(taskDoneD1.id, 'completed')
    db.createTask({ runId: runUnfinished.id, spec: 'Phase 2 still ready' })

    // (d2) Bound Run that is still open with zero tasks yet (awaiting coordination).
    const runOpenEmpty = db.createRun({
      objective: 'Newly created open Run',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_OPEN_EMPTY_RUN
    })

    // Control: completely settled historical Run (all tasks completed, all reports read, no pending asks/gates).
    const runSettled = db.createRun({
      objective: 'Completed historical Run',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: COORD_SETTLED_CONTROL
    })
    const taskSettled = db.createTask({ runId: runSettled.id, spec: 'Finished work' })
    const dispatchSettled = db.createDispatchContext({
      taskId: taskSettled.id,
      assigneeHandle: 'term_worker_settled',
      creator: {
        kind: 'terminal',
        handle: formatOrcaSessionAddress(COORD_SETTLED_CONTROL),
        paneKey: chatPaneKey(COORD_SETTLED_CONTROL),
        orcaSessionId: COORD_SETTLED_CONTROL
      },
      maxDepth: 2
    })
    db.completeDispatch(dispatchSettled.id)
    db.updateTaskStatus(taskSettled.id, 'completed')
    const settledReport = db.insertMessage({
      from: `dispatch:${dispatchSettled.id}`,
      to: `run:${runSettled.id}`,
      subject: 'All done',
      body: 'Completed',
      type: 'worker_done',
      runId: runSettled.id
    })
    db.markAsReadAndDelivered([settledReport.id], {
      kind: 'session',
      sessionId: COORD_SETTLED_CONTROL
    })

    // Use REAL runtimeStatusSweepDeps (no stubbed hasActiveChildWorkers or coordinatorRunBlockReason!).
    const runtime = makeRuntime({ db })
    const prodDeps = runtimeStatusSweepDeps(runtime)

    // Verify real production hasActiveChildWorkers misses (a2)/(b)/(c)/(d) while real coordinatorRunBlockReason catches all of them.
    expect(prodDeps.hasActiveChildWorkers(COORD_ACTIVE_DIRECT, COORD_ACTIVE_DIRECT)).toBe(true)
    expect(prodDeps.hasActiveChildWorkers(COORD_ACTIVE_REBOUND, COORD_ACTIVE_REBOUND)).toBe(false)
    expect(prodDeps.hasActiveChildWorkers(COORD_UNREAD_REPORTS, COORD_UNREAD_REPORTS)).toBe(false)
    expect(prodDeps.hasActiveChildWorkers(COORD_PENDING_ASK, COORD_PENDING_ASK)).toBe(false)
    expect(prodDeps.hasActiveChildWorkers(COORD_PENDING_GATE, COORD_PENDING_GATE)).toBe(false)
    expect(prodDeps.hasActiveChildWorkers(COORD_UNFINISHED_TASK, COORD_UNFINISHED_TASK)).toBe(false)
    expect(prodDeps.hasActiveChildWorkers(COORD_OPEN_EMPTY_RUN, COORD_OPEN_EMPTY_RUN)).toBe(false)

    const deps = {
      ...prodDeps,
      now: () => SWEEP_TEST_NOW,
      ensureHost: async () => rig.host,
      listRemoteHosts: async () => ({ hosts: [] }),
      executeReview: vi.fn(async (_host, sessionId) => {
        const info = attached.get(orcaId(sessionId))!
        const reviewClientId = await seedCompletedReview(rig, sessionId, info.threadId, info.fence)
        return {
          kind: 'answered' as const,
          reply: 'ALL_COMPLETE',
          verdict: parseFinishReviewReply('ALL_COMPLETE'),
          reviewTurn: { clientMessageId: reviewClientId }
        }
      })
    }

    const preview = await previewStatusSweep(runtime, OWNER_CALLER, {}, deps)
    const byId = new Map(preview.chats.map((chat) => [chat.chatId, chat]))

    expect(byId.get(COORD_ACTIVE_DIRECT)?.skipReason).toBe('coordinator_run_active')
    expect(byId.get(COORD_ACTIVE_DIRECT)?.reason).toContain(runDirect.id)
    expect(byId.get(COORD_ACTIVE_DIRECT)?.reason).toContain('active worker')

    expect(byId.get(COORD_ACTIVE_REBOUND)?.skipReason).toBe('coordinator_run_active')
    expect(byId.get(COORD_ACTIVE_REBOUND)?.reason).toContain(runRebound.id)
    expect(byId.get(COORD_ACTIVE_REBOUND)?.reason).toContain('active worker')

    expect(byId.get(COORD_UNREAD_REPORTS)?.skipReason).toBe('coordinator_run_active')
    expect(byId.get(COORD_UNREAD_REPORTS)?.reason).toContain(runUnread.id)
    expect(byId.get(COORD_UNREAD_REPORTS)?.reason).toContain('unread report')

    expect(byId.get(COORD_PENDING_ASK)?.skipReason).toBe('coordinator_run_active')
    expect(byId.get(COORD_PENDING_ASK)?.reason).toContain(runPendingAsk.id)
    expect(byId.get(COORD_PENDING_ASK)?.reason).toContain('pending worker ask')

    expect(byId.get(COORD_PENDING_GATE)?.skipReason).toBe('coordinator_run_active')
    expect(byId.get(COORD_PENDING_GATE)?.reason).toContain(runPendingGate.id)
    expect(byId.get(COORD_PENDING_GATE)?.reason).toContain('decision gate')

    expect(byId.get(COORD_UNFINISHED_TASK)?.skipReason).toBe('coordinator_run_active')
    expect(byId.get(COORD_UNFINISHED_TASK)?.reason).toContain(runUnfinished.id)
    expect(byId.get(COORD_UNFINISHED_TASK)?.reason).toContain('unfinished')

    expect(byId.get(COORD_OPEN_EMPTY_RUN)?.skipReason).toBe('coordinator_run_active')
    expect(byId.get(COORD_OPEN_EMPTY_RUN)?.reason).toContain(runOpenEmpty.id)
    expect(byId.get(COORD_OPEN_EMPTY_RUN)?.reason).toContain('awaiting tasks')

    expect(byId.get(COORD_SETTLED_CONTROL)?.eligible).toBe(true)

    const sweep = await runStatusSweep(runtime, OWNER_CALLER, {}, deps)
    expect(sweep.counts.dispatched).toBe(1)
    expect(sweep.counts.confirmed_autoarchived).toBe(1)
    expect(sweep.counts.skipped).toBe(7)

    // None of the 7 active/continuing coordinator chats were archived or had their Runs detached.
    for (const protectedId of [
      COORD_ACTIVE_DIRECT,
      COORD_ACTIVE_REBOUND,
      COORD_UNREAD_REPORTS,
      COORD_PENDING_ASK,
      COORD_PENDING_GATE,
      COORD_UNFINISHED_TASK,
      COORD_OPEN_EMPTY_RUN
    ]) {
      expect(isChatArchived(protectedId, forkStore)).toBe(false)
    }
    expect(db.getRun(runDirect.id)?.coordinator_orca_session_id).toBe(COORD_ACTIVE_DIRECT)
    expect(db.getRun(runRebound.id)?.coordinator_orca_session_id).toBe(COORD_ACTIVE_REBOUND)
    expect(db.getRun(runUnread.id)?.coordinator_orca_session_id).toBe(COORD_UNREAD_REPORTS)
    expect(db.getRun(runPendingAsk.id)?.coordinator_orca_session_id).toBe(COORD_PENDING_ASK)
    expect(db.getRun(runPendingGate.id)?.coordinator_orca_session_id).toBe(COORD_PENDING_GATE)
    expect(db.getRun(runUnfinished.id)?.coordinator_orca_session_id).toBe(COORD_UNFINISHED_TASK)
    expect(db.getRun(runOpenEmpty.id)?.coordinator_orca_session_id).toBe(COORD_OPEN_EMPTY_RUN)

    // Settled control archived cleanly without detaching its historical Run binding.
    expect(isChatArchived(COORD_SETTLED_CONTROL, forkStore)).toBe(true)
    expect(db.getRun(runSettled.id)?.coordinator_orca_session_id).toBe(COORD_SETTLED_CONTROL)
  })

  it('aborts archive inside admitArchive and post-stop confirmArchiveCommitInLane when a concurrent Run binding arrives', async () => {
    const forkStore = ForkStore.inMemory()
    vi.spyOn(forkStoreModule, 'getActiveForkStore').mockReturnValue(forkStore)
    const rig = await createRestTestRig({
      idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
      isSessionArchived: (id) => isChatArchived(id, forkStore)
    })
    rigs.push(rig)
    setStructuredAgentSessionHost(rig.host)

    const threads = new Map<string, string>()
    configureMultiSessionAcquire(rig, threads)
    const db = new OrchestrationDb(':memory:')
    dbs.push(db)

    const inLaneInfo = await attachDormantSession(rig, RACE_TARGET_IN_LANE, '000000000021', threads)
    const inLaneReviewId = await seedCompletedReview(
      rig,
      RACE_TARGET_IN_LANE,
      inLaneInfo.threadId,
      inLaneInfo.fence
    )

    const postStopInfo = await attachDormantSession(
      rig,
      RACE_TARGET_POST_STOP,
      '000000000022',
      threads
    )
    const postStopReviewId = await seedCompletedReview(
      rig,
      RACE_TARGET_POST_STOP,
      postStopInfo.threadId,
      postStopInfo.fence
    )

    const runtime = makeRuntime({ db })
    const prodDeps = runtimeStatusSweepDeps(runtime)

    // 1. Concurrent bindRun arrives right as archiveChat enters the in-lane admitArchive boundary.
    const settledBeforeBind = db.createRun({
      objective: 'Already settled Run rebound concurrently',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: PRIOR_COORDINATOR
    })
    const settledTask = db.createTask({ runId: settledBeforeBind.id, spec: 'Prior task' })
    db.updateTaskStatus(settledTask.id, 'completed')

    const inLaneBaseline = prodDeps.snapshotCoordinatorRuns(
      RACE_TARGET_IN_LANE,
      RACE_TARGET_IN_LANE
    )
    const inLaneResult = await archiveAfterVerifiedReview({
      entryBase: {
        chatId: RACE_TARGET_IN_LANE,
        sessionId: RACE_TARGET_IN_LANE,
        chatKind: 'agent',
        title: 'In-lane race target',
        botId: null,
        botName: null,
        isHomeChat: false,
        workspaceId: 'workspace-1',
        worktreeId: 'workspace-1',
        provider: 'codex',
        lastActiveAt: SWEEP_TEST_NOW - 24 * HOUR_MS,
        dormantMs: 24 * HOUR_MS
      },
      recheckSummary: {
        eligibleBeforeDispatch: true,
        checkedAt: SWEEP_TEST_NOW,
        lastActiveAt: SWEEP_TEST_NOW - 24 * HOUR_MS,
        dormantMs: 24 * HOUR_MS
      },
      reviewTurn: { clientMessageId: inLaneReviewId },
      reply: 'ALL_COMPLETE',
      host: rig.host,
      coordinatorRunBaseline: inLaneBaseline,
      deps: {
        ...prodDeps,
        now: () => SWEEP_TEST_NOW,
        archiveChat: (id, chatId, opts) =>
          archiveChatSessionAuthorized(runtime, id, {
            store: forkStore,
            chatId,
            now: SWEEP_TEST_NOW,
            admitArchive: async (work) => {
              // Simulate concurrent run-use committing before admitArchive evaluates inside the lane.
              db.bindRun({
                runId: settledBeforeBind.id,
                coordinatorHandle: null,
                coordinatorPaneKey: null,
                coordinatorOrcaSessionId: RACE_TARGET_IN_LANE
              })
              return opts!.admitArchive!(work)
            },
            confirmArchiveCommitInLane: opts?.confirmArchiveCommitInLane
          })
      }
    })

    expect(inLaneResult.chat.outcome).toBe('skipped')
    expect(inLaneResult.chat.skipReason).toBe('coordinator_run_active')
    expect(inLaneResult.chat.reason).toContain(settledBeforeBind.id)
    expect(readChatArchiveRecord(RACE_TARGET_IN_LANE, forkStore)).toBeNull()
    expect(db.getRun(settledBeforeBind.id)?.coordinator_orca_session_id).toBe(RACE_TARGET_IN_LANE)

    // 2. Concurrent createRun arrives AFTER admitArchive passed, while host.close is stopping the child.
    const postStopToken = forkCallerTokens.mint({
      botId: 'bot-builder',
      sessionId: RACE_TARGET_POST_STOP,
      agent: false
    })
    let lateRunId: string | null = null
    const origCloseSession = rig.adapter.closeSession.getMockImplementation()
    rig.adapter.closeSession.mockImplementation(async (sessionId, ...rest) => {
      if (sessionId === RACE_TARGET_POST_STOP && !lateRunId) {
        lateRunId = db.createRun({
          objective: 'Late concurrent Run during stop',
          coordinatorHandle: null,
          coordinatorPaneKey: null,
          coordinatorOrcaSessionId: RACE_TARGET_POST_STOP
        }).id
      }
      return origCloseSession ? origCloseSession(sessionId, ...rest) : true
    })

    const postStopBaseline = prodDeps.snapshotCoordinatorRuns(
      RACE_TARGET_POST_STOP,
      RACE_TARGET_POST_STOP
    )
    const postStopResult = await archiveAfterVerifiedReview({
      entryBase: {
        chatId: RACE_TARGET_POST_STOP,
        sessionId: RACE_TARGET_POST_STOP,
        chatKind: 'agent',
        title: 'Post-stop race target',
        botId: null,
        botName: null,
        isHomeChat: false,
        workspaceId: 'workspace-1',
        worktreeId: 'workspace-1',
        provider: 'codex',
        lastActiveAt: SWEEP_TEST_NOW - 24 * HOUR_MS,
        dormantMs: 24 * HOUR_MS
      },
      recheckSummary: {
        eligibleBeforeDispatch: true,
        checkedAt: SWEEP_TEST_NOW,
        lastActiveAt: SWEEP_TEST_NOW - 24 * HOUR_MS,
        dormantMs: 24 * HOUR_MS
      },
      reviewTurn: { clientMessageId: postStopReviewId },
      reply: 'ALL_COMPLETE',
      host: rig.host,
      coordinatorRunBaseline: postStopBaseline,
      deps: {
        ...prodDeps,
        now: () => SWEEP_TEST_NOW
      }
    })

    expect(lateRunId).not.toBeNull()
    expect(postStopResult.chat.outcome).toBe('skipped')
    expect(postStopResult.chat.skipReason).toBe('coordinator_run_active')
    expect(postStopResult.chat.reason).toContain(lateRunId!)
    expect(readChatArchiveRecord(RACE_TARGET_POST_STOP, forkStore)).toBeNull()
    expect(db.getRun(lateRunId!)?.coordinator_orca_session_id).toBe(RACE_TARGET_POST_STOP)
    // Tab stayed visible so the evicted unarchived chat wakes on the new Run's mail; stopped child's token was revoked.
    expect(rig.store.isSessionTabVisible(RACE_TARGET_POST_STOP)).toBe(true)
    expect(forkCallerTokens.resolve(postStopToken)).toBeNull()
  })

  it('preserves Run bindings on native non-sweep archive (reversible on unarchive) while bouncing Run-tagged reports and escalations and marking asks chat-archived', async () => {
    const forkStore = ForkStore.inMemory()
    vi.spyOn(forkStoreModule, 'getActiveForkStore').mockReturnValue(forkStore)
    const rig = await createRestTestRig({
      idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
      isSessionArchived: (id) => isChatArchived(id, forkStore)
    })
    rigs.push(rig)
    setStructuredAgentSessionHost(rig.host)

    const threads = new Map<string, string>()
    configureMultiSessionAcquire(rig, threads)
    const db = new OrchestrationDb(':memory:')
    dbs.push(db)

    await attachDormantSession(rig, NATIVE_COORD, '000000000031', threads)
    await attachDormantSession(rig, NATIVE_WORKER, '000000000032', threads)

    const run = db.createRun({
      objective: 'Native archive Run',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: NATIVE_COORD
    })
    const task = db.createTask({ runId: run.id, spec: 'Worker task' })
    const dispatch = db.createDispatchContext({
      taskId: task.id,
      assigneeHandle: formatOrcaSessionAddress(NATIVE_WORKER),
      assigneePaneKey: chatPaneKey(NATIVE_WORKER),
      creator: {
        kind: 'terminal',
        handle: formatOrcaSessionAddress(NATIVE_COORD),
        paneKey: chatPaneKey(NATIVE_COORD),
        orcaSessionId: NATIVE_COORD
      },
      maxDepth: 2
    })

    const doneMsg = db.insertMessage({
      from: `dispatch:${dispatch.id}`,
      to: `run:${run.id}`,
      subject: 'Worker finished',
      body: 'Summary of work',
      type: 'worker_done',
      runId: run.id
    })
    const escMsg = db.insertMessage({
      from: `dispatch:${dispatch.id}`,
      to: `run:${run.id}`,
      subject: 'Blocked on credentials',
      body: 'Need access token',
      type: 'escalation',
      runId: run.id
    })
    const ask = db.createQuestion({
      runId: run.id,
      dispatchId: dispatch.id,
      askerHandle: formatOrcaSessionAddress(NATIVE_WORKER),
      question: 'Which env should I target?'
    })

    let delivery!: OrchestrationStructuredMailboxPointerDelivery<never>
    const runtime = makeRuntime({
      db,
      onRedrive: (handle) => {
        delivery.deliverForHandle(handle)
      }
    })
    delivery = new OrchestrationStructuredMailboxPointerDelivery({
      getDb: () => db,
      getMessageWaiters: () => undefined,
      resolveStructuredTarget: (handle) => {
        const custody = structuredMailboxCustody(handle, db)
        return typeof custody === 'object' ? custody : null
      },
      getCliCommand: () => 'orca',
      senderSnapshot: () => ({ name: 'worker', agent: null }),
      host: createStructuredMailboxPointerHost()
    })

    // Archive directly (Finalize / native archive path outside the sweep).
    await archiveChatSessionAuthorized(runtime, NATIVE_COORD, {
      store: forkStore,
      chatId: NATIVE_COORD,
      now: SWEEP_TEST_NOW
    })

    // Run stays bound (NOT detached!) so unarchive restores full coordination.
    expect(db.getRun(run.id)?.coordinator_orca_session_id).toBe(NATIVE_COORD)

    const workerMailbox = `dispatch:${dispatch.id}`
    await vi.waitFor(
      () => {
        expect(db.getMessageById(doneMsg.id)?.read).toBe(1)
        expect(db.getMessageById(escMsg.id)?.read).toBe(1)
        expect(db.getMessageById(ask.message.id)?.read).toBe(1)
        const bounces = db
          .getAllMessages(workerMailbox, 20)
          .toSorted((a, b) => a.sequence - b.sequence)
        expect(bounces).toHaveLength(2)
        expect(bounces.map((b) => b.subject)).toEqual([
          'Undeliverable: Worker finished',
          'Undeliverable: Blocked on credentials'
        ])
      },
      { timeout: 10_000 }
    )

    // Pending ask was stamped with 'dropped:chat-archived' (not 'dropped:no-reader') and did not emit a duplicate bounce.
    const qRow = db.db
      .prepare('SELECT taken_by, status FROM question_threads WHERE message_id = ?')
      .get(ask.message.id)
    expect(qRow).toEqual({ taken_by: 'dropped:chat-archived', status: 'pending' })
    expect(db.hasUnreadMessages(`run:${run.id}`)).toBe(false)

    // Unarchive restores normal delivery on the still-bound Run without rebinding.
    unarchiveChatRecord(forkStore, NATIVE_COORD)
    expect(db.getRun(run.id)?.coordinator_orca_session_id).toBe(NATIVE_COORD)
    // Restore tab visibility so the unarchived chat is reachable again (as reopening an unarchived chat does).
    await rig.store.setSessionTabVisibility(NATIVE_COORD, true)
    const afterUnarchive = db.insertMessage({
      from: `dispatch:${dispatch.id}`,
      to: `run:${run.id}`,
      subject: 'After unarchive',
      body: 'Resumed delivery',
      type: 'status',
      runId: run.id
    })
    expect(delivery.deliverForHandle(`run:${run.id}`)).toBe(true)
    await vi.waitFor(
      () => {
        expect(db.getMessageById(afterUnarchive.id)?.read).toBe(1)
      },
      { timeout: 10_000 }
    )
    expect(
      rig.adapter.dispatch.mock.calls.filter(([req]) => req.sessionId === NATIVE_COORD)
    ).toHaveLength(1)
  })
})
