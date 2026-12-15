// Real-host regressions for M1: archived chats refuse sends and bounce agent mail visibly without parking or bounce loops.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId,
  type OrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import { codexProviderHandle } from '../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { FINISH_REVIEW_PROMPT } from '../../shared/fork-bots/fork-chat-actions'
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
import { AGENT_SESSION_ARCHIVED_REFUSAL_MESSAGE } from '../native-chat/agent-session-wire/operations/structured-agent-session-send-preparation'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { readAgentSessionRecordStore } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import '../runtime/orchestration/db/contract-constants'
import '../runtime/orchestration/db/dispatch-row-writer'
import '../runtime/orchestration/db/messages/mailbox-routing-page'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { structuredMailboxCustody } from '../runtime/orchestration/mailbox/routing/structured-session-mail-target'
import { settleArchivedMailUndeliverable } from '../runtime/orchestration/mailbox/structured-mail/structured-mail-archived-bounce'
import { OrchestrationStructuredMailboxPointerDelivery } from '../runtime/orchestration/mailbox/structured-pointer/structured-mailbox-pointer-delivery'
import {
  createStructuredMailboxPointerHost,
  readStructuredMailAdmitFacts
} from '../runtime/orchestration/mailbox/structured-pointer/structured-mailbox-pointer-host'
import { refuseUndeliverableSessionRecipient } from '../runtime/rpc/methods/orchestration/messaging/session-recipient'
import {
  archiveChatRecord,
  archiveChatSessionAuthorized,
  isChatArchived,
  readChatArchiveRecord
} from './fork-chat-archive'
import { hasUnsettledQueuedCards } from './fork-finish-chat'
import { archiveAfterVerifiedReview } from './fork-status-sweep-archive-step'
import { hasPostReviewJournalActivity } from './fork-status-sweep-post-review-activity'
import {
  createSweepFixtureHarness,
  HOUR_MS,
  SWEEP_TEST_NOW
} from './fork-status-sweep.test-fixture'

function orcaId(value: string): OrcaSessionId {
  if (!isOrcaSessionId(value)) {
    throw new Error(`Expected OrcaSessionId, got ${value}`)
  }
  return value
}

const TARGET_SESSION = orcaId('11111111-1111-4111-8111-111111111111')
const SENDER_SESSION = orcaId('22222222-2222-4222-8222-222222222222')
const GONE_SESSION = orcaId('33333333-3333-4333-8333-333333333333')
const TARGET_THREAD = '019fd532-7c11-7a90-b6de-4e1a2c3d5f70'
const SENDER_THREAD = '019fd532-7c11-7a90-b6de-4e1a2c3d5f71'

function configureMultiSessionAcquire(
  rig: RestTestRig,
  threadsBySession: Map<string, string>
): void {
  let gen = 0
  rig.adapter.acquire.mockImplementation(async ({ identity, fence, spawnToken }) => {
    const sessionId = identity.sessionId
    const threadId = threadsBySession.get(sessionId) ?? TARGET_THREAD
    const id = ++gen
    return {
      acquisitionGeneration: `multi-gen-${id}`,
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

async function attachUuidSession(
  rig: RestTestRig,
  sessionId: string,
  threadId: string,
  threadsBySession: Map<string, string>
): Promise<number> {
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
  return attached.fence
}

async function seedCompletedReview(
  rig: RestTestRig,
  sessionId: string,
  threadId: string,
  fence: number
): Promise<string> {
  const reviewClientId = `review-msg-${sessionId}`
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

type MessageRowSnapshot = {
  id: string
  from_handle: string
  to_handle: string
  subject: string
  body: string
  type: string
  read: number
  delivered_at: string | null
  payload: string | null
}

function messagesTo(db: OrchestrationDb, handle: string): MessageRowSnapshot[] {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: SELECT columns match MessageRowSnapshot above.
  return db.db
    .prepare(
      'SELECT id, from_handle, to_handle, subject, body, type, read, delivered_at, payload FROM messages WHERE to_handle = ? ORDER BY sequence'
    )
    .all(handle) as MessageRowSnapshot[]
}

function makeArchiveRuntime(onRedrive?: (handle: string) => void): OrcaRuntimeService {
  const runtimeStub = {
    bots: {
      list: () => [],
      setChatSession: async () => undefined
    },
    currentLocalStructuredSessionPresentation: () => null,
    captureStructuredAgentSessionPresentation: () => ({ raw: null, saved: [] }),
    retireStructuredAgentSessionTabFromSnapshot: () => undefined,
    removeCapturedStructuredSessionSavedTabs: () => undefined,
    ...(onRedrive ? { deliverPendingMessagesForHandle: onRedrive } : {})
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: archiveChatSessionAuthorized only calls these bot, tab, and mailbox redrive methods.
  return runtimeStub as unknown as OrcaRuntimeService
}

describe('archived chat structured mail delivery (M1)', () => {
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

  function createDeliveryLane(
    db: OrchestrationDb,
    resolveTarget?: (handle: string) => { sessionId: string; dispatchId: null } | null
  ) {
    return new OrchestrationStructuredMailboxPointerDelivery({
      getDb: () => db,
      getMessageWaiters: () => undefined,
      resolveStructuredTarget:
        resolveTarget ??
        ((handle) => {
          const custody = structuredMailboxCustody(handle, db)
          return typeof custody === 'object'
            ? { sessionId: custody.sessionId, dispatchId: null }
            : null
        }),
      getCliCommand: () => 'orca',
      senderSnapshot: () => ({ name: 'sender', agent: null }),
      host: createStructuredMailboxPointerHost()
    })
  }

  it('preserves wake and delivery for a closed (evicted) unarchived chat as control', async () => {
    const forkStore = ForkStore.inMemory()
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

    await attachUuidSession(rig, TARGET_SESSION, TARGET_THREAD, threads)
    await attachUuidSession(rig, SENDER_SESSION, SENDER_THREAD, threads)

    // Evict target from memory without archiving or retiring its tab.
    await rig.host.close(TARGET_SESSION, 'evict')

    const facts = await readStructuredMailAdmitFacts(TARGET_SESSION)
    expect(facts).toMatchObject({ attached: true, fenced: true, refusal: null })

    const targetMailbox = formatOrcaSessionAddress(TARGET_SESSION)
    const senderMailbox = formatOrcaSessionAddress(SENDER_SESSION)
    const msg = db.insertMessage({
      from: senderMailbox,
      to: targetMailbox,
      subject: 'Need status',
      body: 'Are you still awake?',
      type: 'question'
    })

    const delivery = createDeliveryLane(db)
    expect(delivery.deliverForHandle(targetMailbox)).toBe(true)

    await vi.waitFor(
      () => {
        const updated = db.getMessageById(msg.id)
        expect(updated?.read).toBe(1)
        expect(updated?.delivered_at).not.toBeNull()
      },
      { timeout: 10_000 }
    )
    expect(
      rig.adapter.dispatch.mock.calls.filter(([req]) => req.sessionId === TARGET_SESSION)
    ).toHaveLength(1)
    expect(messagesTo(db, senderMailbox)).toHaveLength(0)
  })

  it('rejects already-archived chats at admission and visibly bounces mail for both sweep-archived and Finalize-archived chats', async () => {
    const forkStore = ForkStore.inMemory()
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

    const targetFence = await attachUuidSession(rig, TARGET_SESSION, TARGET_THREAD, threads)
    await attachUuidSession(rig, SENDER_SESSION, SENDER_THREAD, threads)
    const reviewClientId = await seedCompletedReview(
      rig,
      TARGET_SESSION,
      TARGET_THREAD,
      targetFence
    )

    // 1. Archive via real status-sweep archiveAfterVerifiedReview + archiveChatSessionAuthorized.
    const h = createSweepFixtureHarness()
    const runtime = makeArchiveRuntime()
    const sweepResult = await archiveAfterVerifiedReview({
      entryBase: {
        chatId: TARGET_SESSION,
        sessionId: TARGET_SESSION,
        chatKind: 'agent',
        title: 'Dormant target',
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
      reviewTurn: { clientMessageId: reviewClientId },
      reply: 'ALL_COMPLETE',
      host: rig.host,
      deps: {
        ...h.deps,
        sessionRecords: () => readAgentSessionRecordStore(),
        readChatArchive: (chatId) => readChatArchiveRecord(chatId, forkStore),
        isChatIdle: () => true,
        isChatWorking: async () => false,
        hasQueuedCards: (host, id) => hasUnsettledQueuedCards(host, id),
        hasPostReviewActivity: (host, id, turn) => hasPostReviewJournalActivity(host, id, turn),
        hasActiveChildWorkers: () => false,
        archiveChat: (id, chatId, opts) =>
          archiveChatSessionAuthorized(runtime, id, {
            store: forkStore,
            chatId,
            now: SWEEP_TEST_NOW,
            admitArchive: opts?.admitArchive
          })
      }
    })
    expect(sweepResult.chat.outcome).toBe('confirmed_autoarchived')

    // Admission facts and recipient reachability both see the archive refusal immediately.
    const sweepFacts = await readStructuredMailAdmitFacts(TARGET_SESSION)
    expect(sweepFacts).toMatchObject({
      attached: true,
      refusal: AGENT_SESSION_ARCHIVED_REFUSAL_MESSAGE
    })
    const recipientRefusal = refuseUndeliverableSessionRecipient(
      { sessionId: TARGET_SESSION, address: formatOrcaSessionAddress(TARGET_SESSION) },
      readAgentSessionRecordStore(),
      db,
      null
    )
    expect(recipientRefusal).toMatchObject({
      code: 'session_caller_not_live',
      unreachable: 'ended'
    })
    expect(recipientRefusal?.message).toContain('archived')

    // Delivery lane on a sweep-archived chat settles and bounces visibly to the sender instead of parking.
    const targetMailbox = formatOrcaSessionAddress(TARGET_SESSION)
    const senderMailbox = formatOrcaSessionAddress(SENDER_SESSION)
    const sweepMail = db.insertMessage({
      from: senderMailbox,
      to: targetMailbox,
      subject: 'Post-sweep follow-up',
      body: 'Please check this PR',
      type: 'question'
    })

    const delivery = createDeliveryLane(db)
    expect(delivery.deliverForHandle(targetMailbox)).toBe(true)

    await vi.waitFor(
      () => {
        const bounces = messagesTo(db, senderMailbox)
        expect(bounces).toHaveLength(1)
        expect(bounces[0]?.subject).toBe('Undeliverable: Post-sweep follow-up')
        expect(bounces[0]?.type).toBe('escalation')
        expect(bounces[0]?.body).toContain('archived')
        expect(bounces[0]?.read).toBe(1)
      },
      { timeout: 10_000 }
    )
    expect(db.getMessageById(sweepMail.id)?.read).toBe(1)
    expect(db.getStructuredMailSends(targetMailbox)).toHaveLength(0)
    expect(
      rig.adapter.dispatch.mock.calls.filter(([req]) => req.sessionId === TARGET_SESSION)
    ).toHaveLength(0)
    expect(
      rig.adapter.dispatch.mock.calls.filter(([req]) => req.sessionId === SENDER_SESSION)
    ).toHaveLength(1)

    // 2. Finalize-style / archive-record-still-open variant (direct target resolver still names the session).
    const openArchivedSession = orcaId('44444444-4444-4444-8444-444444444444')
    await attachUuidSession(
      rig,
      openArchivedSession,
      '019fd532-7c11-7a90-b6de-4e1a2c3d5f74',
      threads
    )
    archiveChatRecord(forkStore, openArchivedSession, openArchivedSession, SWEEP_TEST_NOW)

    const openArchivedFacts = await readStructuredMailAdmitFacts(openArchivedSession)
    expect(openArchivedFacts).toMatchObject({
      attached: true,
      refusal: AGENT_SESSION_ARCHIVED_REFUSAL_MESSAGE
    })
    const openMailbox = formatOrcaSessionAddress(openArchivedSession)
    const finalizeMail = db.insertMessage({
      from: senderMailbox,
      to: openMailbox,
      subject: 'Finalize-archived ping',
      body: 'Checking open archived chat',
      type: 'question'
    })
    const directDelivery = createDeliveryLane(db, (handle) =>
      handle === openMailbox
        ? { sessionId: openArchivedSession, dispatchId: null }
        : handle === senderMailbox
          ? { sessionId: SENDER_SESSION, dispatchId: null }
          : null
    )
    expect(directDelivery.deliverForHandle(openMailbox)).toBe(true)

    await vi.waitFor(
      () => {
        const bounces = messagesTo(db, senderMailbox)
        expect(bounces).toHaveLength(2)
        expect(bounces[1]?.subject).toBe('Undeliverable: Finalize-archived ping')
        expect(bounces[1]?.read).toBe(1)
      },
      { timeout: 10_000 }
    )
    expect(db.getMessageById(finalizeMail.id)?.read).toBe(1)
    expect(db.getStructuredMailSends(openMailbox)).toHaveLength(0)
    expect(
      rig.adapter.dispatch.mock.calls.filter(([req]) => req.sessionId === openArchivedSession)
    ).toHaveLength(0)
  })

  it('bounces visibly without parking when archive commits concurrently with mail admission and delivery', async () => {
    const forkStore = ForkStore.inMemory()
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

    await attachUuidSession(rig, TARGET_SESSION, TARGET_THREAD, threads)
    await attachUuidSession(rig, SENDER_SESSION, SENDER_THREAD, threads)

    const targetMailbox = formatOrcaSessionAddress(TARGET_SESSION)
    const senderMailbox = formatOrcaSessionAddress(SENDER_SESSION)

    // Mail is already admitted into OrchestrationDb before archive runs.
    const racingMail = db.insertMessage({
      from: senderMailbox,
      to: targetMailbox,
      subject: 'Concurrent mail',
      body: 'Arrived right as archive ran',
      type: 'question'
    })

    const baseHost = createStructuredMailboxPointerHost()
    let archivePromise: Promise<unknown> | null = null
    const runtime = makeArchiveRuntime()
    // Interleave real archive commit right before the delivery pass invokes host.send.
    const racingDelivery = new OrchestrationStructuredMailboxPointerDelivery({
      getDb: () => db,
      getMessageWaiters: () => undefined,
      resolveStructuredTarget: (handle) =>
        handle === targetMailbox
          ? { sessionId: TARGET_SESSION, dispatchId: null }
          : handle === senderMailbox
            ? { sessionId: SENDER_SESSION, dispatchId: null }
            : null,
      getCliCommand: () => 'orca',
      senderSnapshot: () => ({ name: 'sender', agent: null }),
      host: {
        ...baseHost,
        send: async (input) => {
          if (input.sessionId === TARGET_SESSION && !archivePromise) {
            archivePromise = archiveChatSessionAuthorized(runtime, TARGET_SESSION, {
              store: forkStore,
              chatId: TARGET_SESSION,
              now: SWEEP_TEST_NOW,
              admitArchive: async () => 'admit'
            })
            await archivePromise
          }
          return baseHost.send(input)
        }
      }
    })

    expect(racingDelivery.deliverForHandle(targetMailbox)).toBe(true)

    await vi.waitFor(
      () => {
        const bounces = messagesTo(db, senderMailbox)
        expect(bounces).toHaveLength(1)
        expect(bounces[0]?.subject).toBe('Undeliverable: Concurrent mail')
        expect(bounces[0]?.body).toContain(TARGET_SESSION)
        expect(bounces[0]?.read).toBe(1)
      },
      { timeout: 10_000 }
    )
    expect(isChatArchived(TARGET_SESSION, forkStore)).toBe(true)
    expect(db.getMessageById(racingMail.id)?.read).toBe(1)
    expect(db.getStructuredMailSends(targetMailbox)).toHaveLength(0)
    expect(
      rig.adapter.dispatch.mock.calls.filter(([req]) => req.sessionId === TARGET_SESSION)
    ).toHaveLength(0)
  })

  it('bounces live escalations once (F2) while never bouncing heartbeats, already-bounced mail, or archived/gone/system senders', async () => {
    const forkStore = ForkStore.inMemory()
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

    await attachUuidSession(rig, TARGET_SESSION, TARGET_THREAD, threads)
    await attachUuidSession(rig, SENDER_SESSION, SENDER_THREAD, threads)

    // Both target and sender are archived.
    archiveChatRecord(forkStore, TARGET_SESSION, TARGET_SESSION, SWEEP_TEST_NOW)
    archiveChatRecord(forkStore, SENDER_SESSION, SENDER_SESSION, SWEEP_TEST_NOW)

    const targetMailbox = formatOrcaSessionAddress(TARGET_SESSION)
    const archivedSenderMailbox = formatOrcaSessionAddress(SENDER_SESSION)
    const goneSenderMailbox = formatOrcaSessionAddress(GONE_SESSION)

    const fromArchived = db.insertMessage({
      from: archivedSenderMailbox,
      to: targetMailbox,
      subject: 'From archived sender',
      body: 'Should not bounce back to archived chat',
      type: 'question'
    })
    const fromGone = db.insertMessage({
      from: goneSenderMailbox,
      to: targetMailbox,
      subject: 'From gone sender',
      body: 'Should not bounce to unknown session',
      type: 'question'
    })
    const fromSystem = db.insertMessage({
      from: 'orca',
      to: targetMailbox,
      subject: 'System notice',
      body: 'Should not bounce to system',
      type: 'status'
    })
    const alreadyBounced = db.insertMessage({
      from: 'term_live_sender',
      to: targetMailbox,
      subject: 'Undeliverable: Prior',
      body: 'Already marked as undeliverableBounce',
      type: 'escalation',
      payload: JSON.stringify({ undeliverableBounce: true })
    })
    const heartbeatMsg = db.insertMessage({
      from: 'term_live_sender',
      to: targetMailbox,
      subject: 'Heartbeat ping',
      body: 'Heartbeats never bounce',
      type: 'heartbeat'
    })
    const escalationMsg = db.insertMessage({
      from: 'term_live_sender',
      to: targetMailbox,
      subject: 'Blocked on deploy',
      body: 'Need human approval',
      type: 'escalation'
    })

    const delivery = createDeliveryLane(db)
    expect(delivery.deliverForHandle(targetMailbox)).toBe(true)

    await vi.waitFor(
      () => {
        expect(db.getMessageById(fromArchived.id)?.read).toBe(1)
        expect(db.getMessageById(fromGone.id)?.read).toBe(1)
        expect(db.getMessageById(fromSystem.id)?.read).toBe(1)
        expect(db.getMessageById(alreadyBounced.id)?.read).toBe(1)
        expect(db.getMessageById(heartbeatMsg.id)?.read).toBe(1)
        expect(db.getMessageById(escalationMsg.id)?.read).toBe(1)
      },
      { timeout: 10_000 }
    )

    expect(messagesTo(db, archivedSenderMailbox)).toHaveLength(0)
    expect(messagesTo(db, goneSenderMailbox)).toHaveLength(0)
    expect(messagesTo(db, 'orca')).toHaveLength(0)
    // Live sender gets exactly one Undeliverable bounce for its escalation (not for heartbeat or alreadyBounced).
    const liveBounces = messagesTo(db, 'term_live_sender')
    expect(liveBounces).toHaveLength(1)
    expect(liveBounces[0]?.subject).toBe('Undeliverable: Blocked on deploy')
    expect(liveBounces[0]?.from_handle).toBe('orca')
    expect(liveBounces[0]?.type).toBe('escalation')
    expect(db.getStructuredMailSends(targetMailbox)).toHaveLength(0)
    expect(rig.adapter.dispatch).not.toHaveBeenCalled()
  })

  it('rolls back message retirement atomically if bounce insert throws (F3)', async () => {
    const forkStore = ForkStore.inMemory()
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

    await attachUuidSession(rig, TARGET_SESSION, TARGET_THREAD, threads)
    await attachUuidSession(rig, SENDER_SESSION, SENDER_THREAD, threads)
    archiveChatRecord(forkStore, TARGET_SESSION, TARGET_SESSION, SWEEP_TEST_NOW)

    const targetMailbox = formatOrcaSessionAddress(TARGET_SESSION)
    const senderMailbox = formatOrcaSessionAddress(SENDER_SESSION)
    const msg = db.insertMessage({
      from: senderMailbox,
      to: targetMailbox,
      subject: 'Atomic bounce check',
      body: 'Must not silently retire if bounce insert fails',
      type: 'question'
    })

    const insertSpy = vi.spyOn(db, 'insertMessage').mockImplementationOnce(() => {
      throw new Error('SQLITE_FULL: database or disk is full')
    })

    const notified: { to: string; type: string }[] = []
    expect(() =>
      settleArchivedMailUndeliverable({
        db,
        mailboxHandle: targetMailbox,
        sessionId: TARGET_SESSION,
        members: [msg],
        isArchived: (id) => isChatArchived(id, forkStore),
        notifyBounce: (to, type) => {
          notified.push({ to, type })
        }
      })
    ).toThrow('SQLITE_FULL: database or disk is full')

    expect(insertSpy).toHaveBeenCalledTimes(1)
    // Original MUST remain unread because the savepoint rolled back retirement when bounce insert threw.
    expect(db.getMessageById(msg.id)?.read).toBe(0)
    expect(messagesTo(db, senderMailbox)).toHaveLength(0)
    expect(notified).toHaveLength(0)

    // Retry once the transient DB error clears: retires and bounces cleanly.
    const delivery = createDeliveryLane(db)
    expect(delivery.deliverForHandle(targetMailbox)).toBe(true)
    await vi.waitFor(
      () => {
        expect(db.getMessageById(msg.id)?.read).toBe(1)
        const bounces = messagesTo(db, senderMailbox)
        expect(bounces).toHaveLength(1)
        expect(bounces[0]?.subject).toBe('Undeliverable: Atomic bounce check')
      },
      { timeout: 10_000 }
    )
  })
})
