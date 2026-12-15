// Real-host regressions for archive hardening findings L1–L4 (in-lane write failure, admission exceptions, /clear Home Chat lineage, and post-switch rollback).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { codexProviderHandle } from '../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { FINISH_REVIEW_PROMPT } from '../../shared/fork-bots/fork-chat-actions'
import { botChatSessions, type BotChatHost } from '../bots/bot-chat-session'
import { ForkStore } from '../fork-store/fork-store'
import { AgentSessionJournal } from '../native-chat/agent-session-journal/journal-store'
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
import { forkCallerTokens } from './fork-caller-tokens'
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

const NEXT_HOME_THREAD = '019fd532-7c11-7a90-b6de-4e1a2c3d5f81'
const CLEARED_SUCCESSOR_SESSION = '55555555-5555-4555-8555-555555555555'
const CLEARED_SUCCESSOR_THREAD = '019fd532-7c11-7a90-b6de-4e1a2c3d5f82'

function configureMultiSessionAcquire(
  rig: RestTestRig,
  threadsBySession: Map<string, string>
): void {
  let gen = 0
  rig.adapter.acquire.mockImplementation(async ({ identity, fence, spawnToken }) => {
    const sessionId = identity.sessionId
    const threadId = threadsBySession.get(sessionId) ?? HOST_TEST_THREAD
    const id = ++gen
    return {
      acquisitionGeneration: `hardening-gen-${id}`,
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

async function attachAndReviewSession(
  rig: RestTestRig,
  sessionId: string,
  threadId: string,
  threadsBySession?: Map<string, string>
): Promise<{ fence: number; reviewClientId: string }> {
  threadsBySession?.set(sessionId, threadId)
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
    throw new Error(
      `attach refused (${sessionId}): ${attached.refusal.code}: ${attached.refusal.message}`
    )
  }
  await rig.store.setSessionTabVisibility(sessionId, true)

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
    fence: attached.fence,
    origin: 'host',
    body: reviewBody,
    payloadFingerprint: agentSessionSendBodyFingerprint(sessionId, reviewBody)
  })
  await conversation.journal.resolveDispatch({
    clientMessageId: reviewClientId,
    fence: attached.fence,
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
    { fence: attached.fence, ownerFence: attached.fence, turnScope: { kind: 'thread' } }
  )
  return { fence: attached.fence, reviewClientId }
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

describe('status sweep archive hardening (L1–L4)', () => {
  const rigs: RestTestRig[] = []

  afterEach(async () => {
    setStructuredAgentSessionHost(null)
    for (const rig of rigs.splice(0)) {
      await rig.dispose()
    }
    vi.restoreAllMocks()
  })

  it('L1: surfaces in-lane archive write failures without masking or retrying outside the lane', async () => {
    const forkStore = ForkStore.inMemory()
    const rig = await createRestTestRig({
      idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
      isSessionArchived: (id) => isChatArchived(id, forkStore)
    })
    rigs.push(rig)
    setStructuredAgentSessionHost(rig.host)

    const threads = new Map<string, string>()
    configureMultiSessionAcquire(rig, threads)
    const { reviewClientId } = await attachAndReviewSession(
      rig,
      HOST_TEST_SESSION,
      HOST_TEST_THREAD,
      threads
    )
    const runtime = makeFakeArchiveRuntime(() => [])
    const h = createSweepFixtureHarness()
    const mintedToken = forkCallerTokens.mint({
      botId: BUILDER_BOT_ID,
      sessionId: HOST_TEST_SESSION,
      agent: false
    })

    let writeAttempts = 0
    const writeSpy = vi.spyOn(forkStore, 'write').mockImplementationOnce(() => {
      writeAttempts += 1
      throw new Error('EIO: fork store write failed in lane')
    })

    const runArchiveStep = () =>
      archiveAfterVerifiedReview({
        entryBase: {
          chatId: HOST_TEST_SESSION,
          sessionId: HOST_TEST_SESSION,
          chatKind: 'agent',
          title: 'Write failure chat',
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
          sessionRecords: () => ({
            getRecord: (id) => rig.store.getConversation(id),
            listRecords: () => rig.store.listConversations(),
            isSessionTabRetired: (id) => !rig.store.isSessionTabVisible(id)
          }),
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
              admitArchive: opts?.admitArchive,
              confirmArchiveCommitInLane: opts?.confirmArchiveCommitInLane
            })
        }
      })

    const result = await runArchiveStep()

    expect(writeSpy).toHaveBeenCalledTimes(1)
    expect(writeAttempts).toBe(1)
    expect(result.chat.outcome).toBe('failed')
    expect(result.chat.error?.code).toBe('archive_failed')
    expect(result.chat.error?.message).toContain('EIO: fork store write failed in lane')
    expect(readChatArchiveRecord(HOST_TEST_SESSION, forkStore)).toBeNull()
    // F4: session already stopped before afterStoppedInLane threw, so its caller token and surface are retired immediately.
    expect(forkCallerTokens.resolve(mintedToken)).toBeNull()
    expect(rig.store.isSessionTabVisible(HOST_TEST_SESSION)).toBe(false)

    // E7: retry after transient write error clears commits the archive cleanly.
    const retryResult = await runArchiveStep()
    expect(retryResult.chat.outcome).toBe('confirmed_autoarchived')
    expect(readChatArchiveRecord(HOST_TEST_SESSION, forkStore)).toEqual({
      archivedAt: SWEEP_TEST_NOW,
      sessionId: HOST_TEST_SESSION
    })
  })

  it('L2: reports admission and openForAdmit exceptions as failed with the real error while failing closed', async () => {
    const forkStore = ForkStore.inMemory()
    const rig = await createRestTestRig({
      idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
      isSessionArchived: (id) => isChatArchived(id, forkStore)
    })
    rigs.push(rig)
    setStructuredAgentSessionHost(rig.host)

    const { fence, reviewClientId } = await attachAndReviewSession(
      rig,
      HOST_TEST_SESSION,
      HOST_TEST_THREAD
    )
    const runtime = makeFakeArchiveRuntime(() => [])
    const h = createSweepFixtureHarness()

    // 1. admitArchive throws SQLITE_BUSY -> failed with SQLITE_BUSY, NOT concurrent_activity; lane not wedged.
    const admitFailure = await archiveAfterVerifiedReview({
      entryBase: {
        chatId: HOST_TEST_SESSION,
        sessionId: HOST_TEST_SESSION,
        chatKind: 'agent',
        title: 'Busy DB chat',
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
        sessionRecords: () => ({
          getRecord: (id) => rig.store.getConversation(id),
          listRecords: () => rig.store.listConversations(),
          isSessionTabRetired: (id) => !rig.store.isSessionTabVisible(id)
        }),
        readChatArchive: (chatId) => readChatArchiveRecord(chatId, forkStore),
        isChatIdle: () => true,
        isChatWorking: async () => false,
        hasQueuedCards: (host, id) => hasUnsettledQueuedCards(host, id),
        hasPostReviewActivity: (host, id, turn) => hasPostReviewJournalActivity(host, id, turn),
        hasActiveChildWorkers: () => false,
        archiveChat: (id, chatId) =>
          archiveChatSessionAuthorized(runtime, id, {
            store: forkStore,
            chatId,
            now: SWEEP_TEST_NOW,
            admitArchive: async () => {
              throw new Error('SQLITE_BUSY: database is locked')
            }
          })
      }
    })

    expect(admitFailure.chat.outcome).toBe('failed')
    expect(admitFailure.chat.error?.code).toBe('archive_failed')
    expect(admitFailure.chat.error?.message).toContain('SQLITE_BUSY: database is locked')
    expect(readChatArchiveRecord(HOST_TEST_SESSION, forkStore)).toBeNull()

    // Lane is not wedged: a follow-up send still succeeds.
    const sendAfter = await rig.host.send(REST_TEST_CALLER, restTestSend('Still alive', fence))
    expect(sendAfter.ok).toBe(true)

    // 2. openForAdmit throws on a closed (evicted) chat -> failed with real open error, NOT concurrent_activity.
    await rig.host.close(HOST_TEST_SESSION, 'evict')
    const openSpy = vi
      .spyOn(AgentSessionJournal, 'open')
      .mockRejectedValueOnce(new Error('SQLITE_CORRUPT: journal file is corrupted'))

    const closedOutcome = await closeStructuredAgentSessionChild(HOST_TEST_SESSION, {
      runtime,
      openForAdmit: true,
      admitClose: async () => true
    })

    expect(openSpy).toHaveBeenCalledTimes(1)
    expect(closedOutcome.stopped).toBe(false)
    expect(closedOutcome.refusedByAdmission).toBeUndefined()
    expect(closedOutcome.reason).toContain('SQLITE_CORRUPT: journal file is corrupted')
  })

  it('L3: archives a Home Chat continued by /clear via its live successor while still refusing unrelated Home Chat moves', async () => {
    const forkStore = ForkStore.inMemory()
    const rig = await createRestTestRig({
      idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
      isSessionArchived: (id) => isChatArchived(id, forkStore)
    })
    rigs.push(rig)
    setStructuredAgentSessionHost(rig.host)

    const threads = new Map<string, string>()
    configureMultiSessionAcquire(rig, threads)

    // Attach root Home Chat and /clear successor.
    await attachAndReviewSession(rig, HOST_TEST_SESSION, HOST_TEST_THREAD, threads)
    const { reviewClientId } = await attachAndReviewSession(
      rig,
      CLEARED_SUCCESSOR_SESSION,
      CLEARED_SUCCESSOR_THREAD,
      threads
    )

    // Simulate legacy committed /clear pointer on root -> CLEARED_SUCCESSOR_SESSION while bot.chatSessionId stays on root.
    const clearedCommand = {
      command: 'clear' as const,
      phase: 'committed' as const,
      state: 'completed' as const,
      operationId: hostTestOperationId(),
      callerKey: REST_TEST_CALLER.callerKey,
      runtimeFence: 1,
      replacementSessionId: CLEARED_SUCCESSOR_SESSION
    }
    const origGetConversation = rig.store.getConversation
    const origListConversations = rig.store.listConversations
    vi.spyOn(rig.store, 'getConversation').mockImplementation((id) => {
      const view = origGetConversation(id)
      return id === HOST_TEST_SESSION && view
        ? { ...view, conversationCommand: clearedCommand }
        : view
    })
    vi.spyOn(rig.store, 'listConversations').mockImplementation(() =>
      origListConversations().map((view) =>
        view.sessionId === HOST_TEST_SESSION
          ? { ...view, conversationCommand: clearedCommand }
          : view
      )
    )

    let currentHomeSessionId: string | null = HOST_TEST_SESSION
    const bot = () => ({
      id: BUILDER_BOT_ID,
      name: 'Builder',
      folderWorkspaceId: 'workspace-1',
      chatSessionId: currentHomeSessionId
    })
    const runtime = makeFakeArchiveRuntime(
      () => [bot()],
      async (_botId, nextSessionId) => {
        currentHomeSessionId = nextSessionId
      }
    )

    const closedIds: string[] = []
    const homeChats = botChatSessions({
      bots: {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: botChatSessions only reads id, name, folderWorkspaceId, chatSessionId.
        list: () => [bot() as never],
        setChatSession: async (_botId, nextSessionId) => {
          currentHomeSessionId = nextSessionId
          // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: setChatSession return value is unused by reset.
          return bot() as never
        }
      },
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: rig.host implements the full StructuredAgentSessionHost surface.
      host: async () => rig.host as unknown as BotChatHost,
      createChat: async (_bot, nextSessionId) => {
        threads.set(nextSessionId, NEXT_HOME_THREAD)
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
        await rig.store.setSessionTabVisibility(nextSessionId, true)
      },
      showTab: async () => undefined,
      closeChat: async (id, closeOptions) => {
        closedIds.push(id)
        return closeStructuredAgentSessionChild(id, { runtime, ...closeOptions })
      },
      dropUnreadMail: async () => undefined
    })

    const h = createSweepFixtureHarness()
    const result = await archiveAfterVerifiedReview({
      entryBase: {
        chatId: HOST_TEST_SESSION,
        sessionId: CLEARED_SUCCESSOR_SESSION,
        chatKind: 'bot',
        title: 'Cleared Home Chat',
        botId: BUILDER_BOT_ID,
        botName: 'Builder',
        isHomeChat: true,
        workspaceId: 'workspace-1',
        worktreeId: null,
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
        sessionRecords: () => ({
          getRecord: (id) => rig.store.getConversation(id),
          listRecords: () => rig.store.listConversations(),
          isSessionTabRetired: (id) => !rig.store.isSessionTabVisible(id)
        }),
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
            admitArchive: opts?.admitArchive,
            resetHomeChat: (botId, resetOptions) => homeChats.reset(botId, resetOptions)
          })
      }
    })

    expect(result.chat.outcome).toBe('confirmed_autoarchived')
    expect(closedIds).toEqual([CLEARED_SUCCESSOR_SESSION])
    expect(readChatArchiveRecord(HOST_TEST_SESSION, forkStore)).toEqual({
      archivedAt: SWEEP_TEST_NOW,
      sessionId: CLEARED_SUCCESSOR_SESSION
    })
    expect(currentHomeSessionId).not.toBe(HOST_TEST_SESSION)
    expect(currentHomeSessionId).not.toBe(CLEARED_SUCCESSOR_SESSION)

    // Control: if a newer unrelated Home Chat is already active, expecting the old successor refuses cleanly.
    await expect(
      homeChats.reset(BUILDER_BOT_ID, {
        expectedSessionId: CLEARED_SUCCESSOR_SESSION,
        admitClose: async () => true
      })
    ).rejects.toThrow('bot_chat_changed')
  })

  it('L4: rolls back archive if createChat fails, but keeps committed archive if showTab throws after setChatSession switched the bot', async () => {
    const forkStore = ForkStore.inMemory()
    const rig = await createRestTestRig({
      idleSweep: { intervalMs: 60_000, idleMs: () => 60_000 },
      isSessionArchived: (id) => isChatArchived(id, forkStore)
    })
    rigs.push(rig)
    setStructuredAgentSessionHost(rig.host)

    const threads = new Map<string, string>()
    configureMultiSessionAcquire(rig, threads)
    const { reviewClientId } = await attachAndReviewSession(
      rig,
      HOST_TEST_SESSION,
      HOST_TEST_THREAD,
      threads
    )

    let currentHomeSessionId: string | null = HOST_TEST_SESSION
    let failCreateChat = true
    let failShowTab = false
    const bot = () => ({
      id: BUILDER_BOT_ID,
      name: 'Builder',
      folderWorkspaceId: 'workspace-1',
      chatSessionId: currentHomeSessionId
    })
    const runtime = makeFakeArchiveRuntime(
      () => [bot()],
      async (_botId, nextSessionId) => {
        currentHomeSessionId = nextSessionId
      }
    )

    const homeChats = botChatSessions({
      bots: {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: botChatSessions only reads id, name, folderWorkspaceId, chatSessionId.
        list: () => [bot() as never],
        setChatSession: async (_botId, nextSessionId) => {
          currentHomeSessionId = nextSessionId
          // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: setChatSession return value is unused by reset.
          return bot() as never
        }
      },
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: rig.host implements the full StructuredAgentSessionHost surface.
      host: async () => rig.host as unknown as BotChatHost,
      createChat: async (_bot, nextSessionId) => {
        if (failCreateChat) {
          throw new Error('disk_full: createChat failed before switch')
        }
        threads.set(nextSessionId, NEXT_HOME_THREAD)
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
      showTab: async () => {
        if (failShowTab) {
          throw new Error('ui_tab_show_failed: renderer unavailable after Home switch')
        }
      },
      closeChat: (id, closeOptions) =>
        closeStructuredAgentSessionChild(id, { runtime, ...closeOptions }),
      dropUnreadMail: async () => undefined
    })

    const h = createSweepFixtureHarness()
    const runArchive = () =>
      archiveAfterVerifiedReview({
        entryBase: {
          chatId: HOST_TEST_SESSION,
          sessionId: HOST_TEST_SESSION,
          chatKind: 'bot',
          title: 'Home rollback test',
          botId: BUILDER_BOT_ID,
          botName: 'Builder',
          isHomeChat: true,
          workspaceId: 'workspace-1',
          worktreeId: null,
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
          sessionRecords: () => ({
            getRecord: (id) => rig.store.getConversation(id),
            listRecords: () => rig.store.listConversations(),
            isSessionTabRetired: (id) => !rig.store.isSessionTabVisible(id)
          }),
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
              admitArchive: opts?.admitArchive,
              resetHomeChat: (botId, resetOptions) => homeChats.reset(botId, resetOptions)
            })
        }
      })

    // 1. createChat throws before setChatSession -> archive IS rolled back and bot stays on old Home Chat.
    const createFailed = await runArchive()
    expect(createFailed.chat.outcome).toBe('failed')
    expect(createFailed.chat.error?.message).toContain('disk_full: createChat failed before switch')
    expect(currentHomeSessionId).toBe(HOST_TEST_SESSION)
    expect(readChatArchiveRecord(HOST_TEST_SESSION, forkStore)).toBeNull()

    // 2. Retry succeeds in creating + switching Home Chat, then showTab throws post-switch ->
    //    old Home Chat MUST stay archived and bot remains on new Home Chat.
    failCreateChat = false
    failShowTab = true
    const showTabFailed = await runArchive()
    expect(showTabFailed.chat.outcome).toBe('failed')
    expect(showTabFailed.chat.error?.message).toContain(
      'ui_tab_show_failed: renderer unavailable after Home switch'
    )
    expect(currentHomeSessionId).not.toBe(HOST_TEST_SESSION)
    expect(readChatArchiveRecord(HOST_TEST_SESSION, forkStore)).toEqual({
      archivedAt: SWEEP_TEST_NOW,
      sessionId: HOST_TEST_SESSION
    })
    expect(showTabFailed.chat.archiveConfirmation?.archivedAfterReadback).toBe(true)
  })
})
