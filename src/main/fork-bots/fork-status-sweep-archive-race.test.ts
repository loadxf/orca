import { afterEach, describe, expect, it, vi } from 'vitest'
import { codexProviderHandle } from '../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import {
  FINISH_REVIEW_PROMPT,
  parseFinishReviewReply
} from '../../shared/fork-bots/fork-chat-actions'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { botChatSessions, type BotChatHost } from '../bots/bot-chat-session'
import { ForkStore } from '../fork-store/fork-store'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import {
  HOST_TEST_SESSION,
  HOST_TEST_THREAD,
  hostTestAttachParams,
  hostTestOperationId
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  REST_TEST_CALLER,
  createRestTestRig,
  restTestSend,
  type RestTestRig
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-rest-test-rig.test-fixture'
import { closeStructuredAgentSessionChild } from '../runtime/agent-session/lifecycle/structured-agent-session-close'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  archiveChatSessionAuthorized,
  isChatArchived,
  readChatArchiveRecord
} from './fork-chat-archive'
import { hasUnsettledQueuedCards } from './fork-finish-chat'
import { archiveAfterVerifiedReview } from './fork-status-sweep-archive-step'
import { hasPostReviewJournalActivity } from './fork-status-sweep-post-review-activity'
import {
  BUILDER_BOT_ID,
  HOUR_MS,
  SWEEP_TEST_NOW,
  createSweepFixtureHarness
} from './fork-status-sweep.test-fixture'

const NEXT_HOME_THREAD = '019fd532-7c11-7a90-b6de-4e1a2c3d5f61'

async function setupReviewedSessionOnRealHost(options: { forkStore: ForkStore }): Promise<{
  rig: RestTestRig
  sessionId: string
  fence: number
  reviewClientId: string
}> {
  const { forkStore } = options
  const rig = await createRestTestRig({
    idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
    isSessionArchived: (id) => isChatArchived(id, forkStore)
  })
  setStructuredAgentSessionHost(rig.host)

  const attached = await rig.host.attach(REST_TEST_CALLER, hostTestAttachParams(null))
  if (!attached.ok) {
    throw new Error(`attach refused: ${attached.refusal.code}`)
  }
  await rig.store.setSessionTabVisibility(HOST_TEST_SESSION, true)

  const reviewClientId = 'review-msg-race-1'
  const conversation = await rig.host.conversation(HOST_TEST_SESSION)
  const reviewBody = {
    kind: 'message' as const,
    role: 'user' as const,
    blocks: [{ type: 'text' as const, text: FINISH_REVIEW_PROMPT }],
    origin: 'card-answer' as const
  }
  await conversation.journal.appendSubmission({
    clientMessageId: reviewClientId,
    fence: attached.fence,
    origin: 'host',
    body: reviewBody,
    payloadFingerprint: agentSessionSendBodyFingerprint(HOST_TEST_SESSION, reviewBody)
  })
  await conversation.journal.resolveDispatch({
    clientMessageId: reviewClientId,
    fence: attached.fence,
    state: 'accepted',
    providerIdentity: {
      provider: 'codex',
      threadId: HOST_TEST_THREAD,
      turnId: 'turn-review-1',
      ordinal: 1
    }
  })
  await conversation.journal.appendItem(
    { provider: 'codex', threadId: HOST_TEST_THREAD, turnId: 'turn-review-1', ordinal: 0 },
    {
      kind: 'turn',
      turnId: 'turn-review-1',
      state: 'completed',
      outcome: 'success',
      userItemId: `orca:${reviewClientId}`
    },
    { fence: attached.fence, ownerFence: attached.fence, turnScope: { kind: 'thread' } }
  )

  return {
    rig,
    sessionId: HOST_TEST_SESSION,
    fence: attached.fence,
    reviewClientId
  }
}

function makeFakeArchiveRuntime(
  botsList: () => {
    id: string
    name: string
    folderWorkspaceId: string
    chatSessionId: string | null
  }[],
  setChatSession: (botId: string, nextSessionId: string) => Promise<void> = async () => undefined
): OrcaRuntimeService {
  const runtimeStub = {
    bots: {
      list: botsList,
      setChatSession
    },
    currentLocalStructuredSessionPresentation: () => null,
    captureStructuredAgentSessionPresentation: () => ({ raw: null, saved: [] }),
    retireStructuredAgentSessionTabFromSnapshot: () => undefined,
    removeCapturedStructuredSessionSavedTabs: () => undefined
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: archiveChatSessionAuthorized and closeStructuredAgentSessionChild only call these bot and tab presentation methods.
  return runtimeStub as unknown as OrcaRuntimeService
}

describe('status sweep archive vs input admission race (S4 / N1)', () => {
  const rigs: RestTestRig[] = []

  afterEach(async () => {
    setStructuredAgentSessionHost(null)
    for (const rig of rigs.splice(0)) {
      await rig.dispose()
    }
    vi.restoreAllMocks()
  })

  it('aborts archive as concurrent_activity when a real host.send lands after the pre-archive guard but before close enters host serialization', async () => {
    const forkStore = ForkStore.inMemory()
    const { rig, sessionId, fence, reviewClientId } = await setupReviewedSessionOnRealHost({
      forkStore
    })
    rigs.push(rig)

    const runtime = makeFakeArchiveRuntime(() => [])
    const h = createSweepFixtureHarness()
    let preArchiveGuardChecks = 0
    let lateSendDone: Promise<unknown> | null = null

    const deps = {
      ...h.deps,
      sessionRecords: () => ({
        getRecord: (id: string) => rig.store.getConversation(id),
        listRecords: () => rig.store.listConversations(),
        isSessionTabRetired: (id: string) => !rig.store.isSessionTabVisible(id)
      }),
      readChatArchive: (chatId: string) => readChatArchiveRecord(chatId, forkStore),
      isChatIdle: () => true,
      isChatWorking: async () => false,
      hasQueuedCards: (host: typeof rig.host, id: string) => hasUnsettledQueuedCards(host, id),
      hasPostReviewActivity: (
        host: typeof rig.host,
        id: string,
        turn: { clientMessageId: string }
      ) => hasPostReviewJournalActivity(host, id, turn),
      hasActiveChildWorkers: () => {
        preArchiveGuardChecks += 1
        // S4 window: after the outer pre-archive guard passes, a real user message is admitted
        // to the host BEFORE archiveChat enters host.close / host.serialize(sessionId).
        if (preArchiveGuardChecks === 1) {
          lateSendDone = rig.host.send(
            REST_TEST_CALLER,
            restTestSend('Wait, do not archive this chat!', fence)
          )
        }
        return false
      },
      archiveChat: async (
        id: string,
        chatId: string,
        options?: Parameters<typeof h.deps.archiveChat>[2]
      ) => {
        // Ensure the racing send commits in host.serialize(sessionId) ahead of archiveChat.
        await lateSendDone
        return archiveChatSessionAuthorized(runtime, id, {
          store: forkStore,
          chatId,
          now: SWEEP_TEST_NOW + 5000,
          ...(options?.admitArchive ? { admitArchive: options.admitArchive } : {})
        })
      }
    }

    const result = await archiveAfterVerifiedReview({
      entryBase: {
        chatId: sessionId,
        sessionId,
        chatKind: 'agent',
        title: 'Racing chat',
        botId: null,
        botName: null,
        isHomeChat: false,
        workspaceId: 'workspace-1',
        worktreeId: 'workspace-1',
        provider: 'codex',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      recheckSummary: {
        eligibleBeforeDispatch: true,
        checkedAt: SWEEP_TEST_NOW,
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      reviewTurn: { clientMessageId: reviewClientId },
      reply: 'ALL_COMPLETE',
      host: rig.host,
      deps
    })

    expect(result.skipStage).toBe('before_archive')
    expect(result.chat).toMatchObject({
      outcome: 'skipped',
      skipReason: 'concurrent_activity',
      archiveConfirmation: { attempted: false, confirmed: false, archivedAfterReadback: false }
    })
    expect(readChatArchiveRecord(sessionId, forkStore)).toBeNull()
    expect(rig.host.hasSession(sessionId)).toBe(true)
    const sent = await lateSendDone
    expect(sent).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(rig.adapter.dispatch).toHaveBeenCalledTimes(1))
  })

  it('serializes host.send behind the archive critical section and refuses late sends after archive commits in-lane', async () => {
    const forkStore = ForkStore.inMemory()
    const { rig, sessionId, fence, reviewClientId } = await setupReviewedSessionOnRealHost({
      forkStore
    })
    rigs.push(rig)

    const runtime = makeFakeArchiveRuntime(() => [])
    const h = createSweepFixtureHarness()

    const events: string[] = []
    let enteredInLaneAdmit: (() => void) | undefined
    const inLaneAdmitEntered = new Promise<void>((resolve) => {
      enteredInLaneAdmit = resolve
    })
    let releaseInLaneAdmit: (() => void) | undefined
    const allowInLaneAdmitToFinish = new Promise<void>((resolve) => {
      releaseInLaneAdmit = resolve
    })

    const deps = {
      ...h.deps,
      sessionRecords: () => ({
        getRecord: (id: string) => rig.store.getConversation(id),
        listRecords: () => rig.store.listConversations(),
        isSessionTabRetired: (id: string) => !rig.store.isSessionTabVisible(id)
      }),
      readChatArchive: (chatId: string) => readChatArchiveRecord(chatId, forkStore),
      isChatIdle: () => true,
      isChatWorking: async () => false,
      hasQueuedCards: (host: typeof rig.host, id: string) => hasUnsettledQueuedCards(host, id),
      hasPostReviewActivity: (
        host: typeof rig.host,
        id: string,
        turn: { clientMessageId: string }
      ) => hasPostReviewJournalActivity(host, id, turn),
      hasActiveChildWorkers: () => false,
      archiveChat: (
        id: string,
        chatId: string,
        options?: Parameters<typeof h.deps.archiveChat>[2]
      ) =>
        archiveChatSessionAuthorized(runtime, id, {
          store: forkStore,
          chatId,
          now: SWEEP_TEST_NOW + 6000,
          admitArchive: async (work) => {
            events.push('admit-entered')
            enteredInLaneAdmit?.()
            await allowInLaneAdmitToFinish
            const verdict = await options!.admitArchive!(work)
            events.push('admit-finished')
            return verdict
          }
        })
    }

    const archivePromise = archiveAfterVerifiedReview({
      entryBase: {
        chatId: sessionId,
        sessionId,
        chatKind: 'agent',
        title: 'Serialized archive chat',
        botId: null,
        botName: null,
        isHomeChat: false,
        workspaceId: 'workspace-1',
        worktreeId: 'workspace-1',
        provider: 'codex',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      recheckSummary: {
        eligibleBeforeDispatch: true,
        checkedAt: SWEEP_TEST_NOW,
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      reviewTurn: { clientMessageId: reviewClientId },
      reply: 'ALL_COMPLETE',
      host: rig.host,
      deps
    })

    await inLaneAdmitEntered

    // Fire a real host.send WHILE archive holds host.serialize(sessionId): it must wait until
    // archive finishes and then be refused because archiveChatRecord committed inside the lane.
    let lateSendSettled = false
    const lateSendPromise = rig.host
      .send(REST_TEST_CALLER, restTestSend('Arrived during archive critical section', fence))
      .then((res) => {
        lateSendSettled = true
        events.push('late-send-settled')
        return res
      })

    await Promise.resolve()
    await Promise.resolve()
    expect(lateSendSettled).toBe(false)

    releaseInLaneAdmit?.()

    const [archiveResult, lateSendResult] = await Promise.all([archivePromise, lateSendPromise])
    expect(events).toEqual(['admit-entered', 'admit-finished', 'late-send-settled'])
    expect(archiveResult.chat).toMatchObject({
      outcome: 'confirmed_autoarchived',
      archiveConfirmation: {
        attempted: true,
        confirmed: true,
        archivedAfterReadback: true,
        archivedAt: SWEEP_TEST_NOW + 6000
      }
    })
    expect(readChatArchiveRecord(sessionId, forkStore)).toEqual({
      archivedAt: SWEEP_TEST_NOW + 6000,
      sessionId
    })
    expect(lateSendResult).toMatchObject({
      ok: false,
      refusal: {
        code: 'agent_session_operation_invalid',
        message: expect.stringContaining('archived')
      }
    })
  })

  it('re-checks active child workers inside the close lane and coordinates Home Chat reset without deadlock', async () => {
    const forkStore = ForkStore.inMemory()
    const { rig, sessionId, reviewClientId } = await setupReviewedSessionOnRealHost({ forkStore })
    rigs.push(rig)

    let builderHomeSessionId: string | null = sessionId
    const runtime = makeFakeArchiveRuntime(
      () => [
        {
          id: BUILDER_BOT_ID,
          name: 'Builder',
          folderWorkspaceId: 'builder-home',
          chatSessionId: builderHomeSessionId
        }
      ],
      async (_botId, nextSessionId) => {
        builderHomeSessionId = nextSessionId
      }
    )

    const createdHomeIds: string[] = []
    let nextGen = 100
    rig.adapter.acquire.mockImplementation(async ({ identity, fence, spawnToken }) => {
      const targetId = identity.sessionId
      return {
        acquisitionGeneration: `generation-${++nextGen}`,
        process: { hostId: 'local', pid: 4242, processStartTimeMs: 1_700_000_000_000, spawnToken },
        link: {
          linkId: `link-${targetId}-${fence}`,
          handle: codexProviderHandle(targetId === sessionId ? HOST_TEST_THREAD : NEXT_HOME_THREAD),
          origin: rig.store.getRecord(targetId)?.providerHandleChain.length
            ? ('resumed' as const)
            : ('created' as const),
          mintedAtFence: fence,
          observedAt: rig.clock.now
        }
      }
    })
    const homeChats = botChatSessions({
      bots: runtime.bots,
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: rig.host implements StructuredAgentSessionHost methods used by botChatSessions.reset.
      host: async () => rig.host as unknown as BotChatHost,
      createChat: async (_bot, nextSessionId) => {
        createdHomeIds.push(nextSessionId)
        const nextAttached = await rig.host.attach(
          REST_TEST_CALLER,
          hostTestAttachParams(null, {
            envelope: {
              sessionId: nextSessionId,
              clientOperationId: hostTestOperationId(),
              expectedRuntimeFence: null,
              payloadFingerprint: '0'.repeat(64)
            },
            providerHandle: { kind: 'codex', threadId: NEXT_HOME_THREAD }
          })
        )
        if (!nextAttached.ok) {
          throw new Error(`create home attach refused: ${nextAttached.refusal.code}`)
        }
      },
      showTab: async () => undefined,
      closeChat: (id, closeOptions) =>
        closeStructuredAgentSessionChild(id, { runtime, ...closeOptions }),
      dropUnreadMail: async () => undefined
    })

    // Part 1: Child worker spawns after outer pre-archive check, before in-lane admitArchive runs.
    const h = createSweepFixtureHarness()
    let workerCheckCount = 0
    const childWorkerResult = await archiveAfterVerifiedReview({
      entryBase: {
        chatId: sessionId,
        sessionId,
        chatKind: 'bot',
        title: 'Builder Home',
        botId: BUILDER_BOT_ID,
        botName: 'Builder',
        isHomeChat: true,
        workspaceId: 'workspace-1',
        worktreeId: null,
        provider: 'codex',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      recheckSummary: {
        eligibleBeforeDispatch: true,
        checkedAt: SWEEP_TEST_NOW,
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      reviewTurn: { clientMessageId: reviewClientId },
      reply: 'ALL_COMPLETE',
      host: rig.host,
      deps: {
        ...h.deps,
        sessionRecords: () => ({
          getRecord: (id: string) => rig.store.getConversation(id),
          listRecords: () => rig.store.listConversations(),
          isSessionTabRetired: (id: string) => !rig.store.isSessionTabVisible(id)
        }),
        readChatArchive: (chatId: string) => readChatArchiveRecord(chatId, forkStore),
        isChatIdle: () => true,
        isChatWorking: async () => false,
        hasQueuedCards: (host, id) => hasUnsettledQueuedCards(host, id),
        hasPostReviewActivity: (host, id, turn) => hasPostReviewJournalActivity(host, id, turn),
        hasActiveChildWorkers: () => {
          workerCheckCount += 1
          return workerCheckCount >= 2
        },
        archiveChat: (id, chatId, options) =>
          archiveChatSessionAuthorized(runtime, id, {
            store: forkStore,
            chatId,
            now: SWEEP_TEST_NOW + 7000,
            ...(options?.admitArchive ? { admitArchive: options.admitArchive } : {}),
            resetHomeChat: (botId, resetOptions) => homeChats.reset(botId, resetOptions)
          })
      }
    })

    expect(workerCheckCount).toBe(2)
    expect(childWorkerResult.chat).toMatchObject({
      outcome: 'skipped',
      skipReason: 'concurrent_activity'
    })
    expect(builderHomeSessionId).toBe(sessionId)
    expect(createdHomeIds).toEqual([])
    expect(readChatArchiveRecord(sessionId, forkStore)).toBeNull()

    // Part 2: Clean Home Chat archive + concurrent botChatSessions.sendToChat routes cleanly to the
    // newly created Home Chat without deadlock (same lock order: underBotChatLock -> host.serialize).
    let enteredResetClose: (() => void) | undefined
    const resetCloseEntered = new Promise<void>((resolve) => {
      enteredResetClose = resolve
    })
    let releaseResetClose: (() => void) | undefined
    const allowResetClose = new Promise<void>((resolve) => {
      releaseResetClose = resolve
    })

    const homeArchivePromise = archiveAfterVerifiedReview({
      entryBase: {
        chatId: sessionId,
        sessionId,
        chatKind: 'bot',
        title: 'Builder Home',
        botId: BUILDER_BOT_ID,
        botName: 'Builder',
        isHomeChat: true,
        workspaceId: 'workspace-1',
        worktreeId: null,
        provider: 'codex',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      recheckSummary: {
        eligibleBeforeDispatch: true,
        checkedAt: SWEEP_TEST_NOW,
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS,
        dormantMs: 20 * HOUR_MS
      },
      reviewTurn: { clientMessageId: reviewClientId },
      reply: parseFinishReviewReply('ALL_COMPLETE').outcome === 'complete' ? 'ALL_COMPLETE' : '',
      host: rig.host,
      deps: {
        ...h.deps,
        sessionRecords: () => ({
          getRecord: (id: string) => rig.store.getConversation(id),
          listRecords: () => rig.store.listConversations(),
          isSessionTabRetired: (id: string) => !rig.store.isSessionTabVisible(id)
        }),
        readChatArchive: (chatId: string) => readChatArchiveRecord(chatId, forkStore),
        isChatIdle: () => true,
        isChatWorking: async () => false,
        hasQueuedCards: (host, id) => hasUnsettledQueuedCards(host, id),
        hasPostReviewActivity: (host, id, turn) => hasPostReviewJournalActivity(host, id, turn),
        hasActiveChildWorkers: () => false,
        archiveChat: (id, chatId, options) =>
          archiveChatSessionAuthorized(runtime, id, {
            store: forkStore,
            chatId,
            now: SWEEP_TEST_NOW + 8000,
            admitArchive: async (work) => {
              enteredResetClose?.()
              await allowResetClose
              return options!.admitArchive!(work)
            },
            resetHomeChat: (botId, resetOptions) => homeChats.reset(botId, resetOptions)
          })
      }
    })

    await resetCloseEntered
    const concurrentBotSendPromise = homeChats.sendToChat(
      BUILDER_BOT_ID,
      'Fresh task after Home Chat archive'
    )
    releaseResetClose?.()

    const [homeArchiveResult, delivered] = await Promise.all([
      homeArchivePromise,
      concurrentBotSendPromise
    ])

    expect(homeArchiveResult.chat).toMatchObject({
      outcome: 'confirmed_autoarchived',
      isHomeChat: true,
      archiveConfirmation: {
        attempted: true,
        confirmed: true,
        archivedAfterReadback: true,
        archivedAt: SWEEP_TEST_NOW + 8000
      }
    })
    expect(createdHomeIds).toHaveLength(1)
    expect(builderHomeSessionId).toBe(createdHomeIds[0])
    expect(delivered.sessionId).toBe(createdHomeIds[0])
    expect(delivered.outcome.kind).not.toBe('refused')
    expect(readChatArchiveRecord(sessionId, forkStore)).toEqual({
      archivedAt: SWEEP_TEST_NOW + 8000,
      sessionId
    })
  })
})
