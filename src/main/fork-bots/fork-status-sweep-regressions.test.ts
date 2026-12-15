import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentSessionStatusSummary } from '../../shared/agent-session/agent-session-wire'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { normalizePromptField } from '../../shared/agent-status/contracts/agent-status-field-normalization'
import {
  FINISH_REVIEW_PROMPT,
  parseFinishReviewReply
} from '../../shared/fork-bots/fork-chat-actions'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { botChatSessions, type BotChatHost } from '../bots/bot-chat-session'
import { ForkStore } from '../fork-store/fork-store'
import { createTrackedJournalOpener } from '../native-chat/agent-session-journal/store-lifecycle/journal-host-database-test-support'
import { StructuredAgentSessionSavedStatus } from '../native-chat/agent-session-wire/observations/structured-agent-session-saved-status'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { archiveChatSessionAuthorized, readChatArchiveRecord } from './fork-chat-archive'
import { executeNativeFinishReview, type FinishReviewHost } from './fork-finish-chat'
import {
  FORK_STATUS_SWEEP_UNAUTHORIZED,
  previewStatusSweep,
  runStatusSweep
} from './fork-status-sweep'
import { listConfiguredRemoteHosts } from './fork-status-sweep-deps'
import { hasPostReviewJournalActivity } from './fork-status-sweep-post-review-activity'
import {
  STATUS_SWEEP_ALREADY_RUNNING,
  createStatusSweepRunRegistry
} from './fork-status-sweep-runs'
import {
  BUILDER_BOT_ID,
  BUILDER_CHAT,
  HOUR_MS,
  OWNER_CALLER,
  SWEEP_TEST_NOW,
  UNUSED_RUNTIME,
  createSweepFixtureHarness,
  makeSweepFixtureRecord
} from './fork-status-sweep.test-fixture'

describe('status sweep review regressions (real persistence, readback, dispatch, auth, tracked runs)', () => {
  const tempDirs: string[] = []
  const openers: ReturnType<typeof createTrackedJournalOpener>[] = []

  afterEach(async () => {
    for (const opener of openers.splice(0)) {
      await opener.closeAll()
    }
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('archives clean reviews when StructuredAgentSessionSavedStatus persists normalized lastTurn, resets Home Chat, and skips genuine post-review journal messages', async () => {
    const cleanHomeId = BUILDER_CHAT
    const concurrentAgentId = 'fffffff2-2222-4222-8222-222222222222'
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-sweep-journal-'))
    tempDirs.push(stateDir)
    const opener = createTrackedJournalOpener()
    openers.push(opener)

    const cleanJournal = await opener.open({
      identity: {
        sessionId: cleanHomeId,
        workspaceId: folderWorkspaceKey('builder-home'),
        hostId: 'local',
        agent: 'codex',
        providerHandle: { transport: 'codex-app-server', agent: 'codex', nativeId: 't-clean' }
      },
      stateDirectory: stateDir
    })
    const concurrentJournal = await opener.open({
      identity: {
        sessionId: concurrentAgentId,
        workspaceId: 'wt-concurrent',
        hostId: 'local',
        agent: 'codex',
        providerHandle: {
          transport: 'codex-app-server',
          agent: 'codex',
          nativeId: 't-concurrent'
        }
      },
      stateDirectory: stateDir
    })
    const journalsById = new Map([
      [cleanHomeId, cleanJournal],
      [concurrentAgentId, concurrentJournal]
    ])

    const dormantAt = SWEEP_TEST_NOW - 20 * HOUR_MS
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: cleanHomeId,
        workspaceId: folderWorkspaceKey('builder-home'),
        title: 'Builder Home Chat',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: concurrentAgentId,
        workspaceId: 'wt-concurrent',
        workspaceKind: 'git-worktree',
        title: 'Agent receiving post-review message',
        lastActiveAt: dormantAt + 1000
      })
    ])

    // Drive the real StructuredAgentSessionSavedStatus observer that writes 200-char normalized lastTurn.
    const savedStatusDeps = {
      store: {
        getRecord: (id: string) => h.recordsById.get(id) ?? null,
        updateRecord: async (
          id: string,
          update: {
            kind: 'last-turn'
            lastTurn?: ReturnType<typeof makeSweepFixtureRecord>['lastTurn']
          }
        ) => {
          const existing = h.recordsById.get(id)
          if (existing) {
            h.recordsById.set(id, { ...existing, lastTurn: update.lastTurn })
          }
        }
      },
      logger: { warn() {} }
    }
    type SavedStatusDeps = ReturnType<
      ConstructorParameters<typeof StructuredAgentSessionSavedStatus>[0]
    >
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: StructuredAgentSessionSavedStatus only reads store.getRecord, store.updateRecord, and logger.warn.
    const typedSavedStatusDeps = savedStatusDeps as unknown as SavedStatusDeps
    const savedStatus = new StructuredAgentSessionSavedStatus(() => typedSavedStatusDeps)

    // Real ForkStore + real archiveChatSessionAuthorized + real botChatSessions.reset for Home Chat.
    const forkStore = ForkStore.inMemory()
    let builderHomeSessionId: string | null = cleanHomeId
    const closedSessions: string[] = []
    const createdHomeSessions: string[] = []
    const fakeRuntimeStub = {
      bots: {
        list: () => [
          {
            id: BUILDER_BOT_ID,
            name: 'Builder',
            folderWorkspaceId: 'builder-home',
            chatSessionId: builderHomeSessionId
          }
        ],
        setChatSession: async (_botId: string, nextSessionId: string) => {
          builderHomeSessionId = nextSessionId
        }
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: archiveChatSessionAuthorized with resetHomeChat only reads runtime.bots.list and setChatSession.
    const fakeRuntime = fakeRuntimeStub as unknown as OrcaRuntimeService
    const homeChatHostStub = {
      conversation: async (id: string) => ({ journal: journalsById.get(id)! }),
      isSessionTabVisible: () => false,
      setSessionTabVisibility: async () => undefined,
      setUserConversationName: async () => undefined,
      deps: {
        store: {
          getConversation: (id: string) => h.recordsById.get(id) ?? null,
          listConversations: () => [...h.recordsById.values()],
          isSessionTabVisible: () => true
        }
      }
    }
    const homeChats = botChatSessions({
      bots: fakeRuntime.bots,
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: botChatSessions.reset only invokes conversation, tab/name helpers, and store conversation reads.
      host: async () => homeChatHostStub as unknown as BotChatHost,
      createChat: async (_bot, nextSessionId) => {
        createdHomeSessions.push(nextSessionId)
        const nextJournal = await opener.open({
          identity: {
            sessionId: nextSessionId,
            workspaceId: folderWorkspaceKey('builder-home'),
            hostId: 'local',
            agent: 'codex',
            providerHandle: null
          },
          stateDirectory: stateDir
        })
        journalsById.set(nextSessionId, nextJournal)
      },
      showTab: async () => undefined,
      closeChat: async (id, closeOptions) => {
        if (closeOptions?.admitClose) {
          const admitted = await closeOptions.admitClose({
            sessionId: id,
            state: 'idle',
            reads: journalsById.get(id)?.reads
          })
          if (!admitted) {
            return { stopped: false, refusedByAdmission: true, reason: 'Close refused in lane.' }
          }
        }
        closedSessions.push(id)
        closeOptions?.afterStoppedInLane?.()
        return { stopped: true }
      },
      dropUnreadMail: async () => undefined
    })

    const journalHostStub = {
      journalReads: async (sessionId: string) => journalsById.get(sessionId)!.reads,
      deps: {
        store: {
          getConversation: (id: string) => (h.recordsById.has(id) ? { currentFence: 1 } : null)
        }
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test passes explicit review/idle/working deps so host only serves journalReads and store.getConversation.
    const journalHost = journalHostStub as unknown as FinishReviewHost

    h.executeReview.mockImplementation(async (_host, sessionId) => {
      const journal = journalsById.get(sessionId)!
      const dispatchedAt = SWEEP_TEST_NOW + 1000
      const reviewClientId = `review-${sessionId}`
      const reviewBody = {
        kind: 'message' as const,
        role: 'user' as const,
        blocks: [{ type: 'text' as const, text: FINISH_REVIEW_PROMPT }],
        origin: 'card-answer' as const
      }
      await journal.appendSubmission({
        clientMessageId: reviewClientId,
        fence: 1,
        origin: 'host',
        body: reviewBody,
        payloadFingerprint: agentSessionSendBodyFingerprint(sessionId, reviewBody)
      })
      await journal.resolveDispatch({
        clientMessageId: reviewClientId,
        fence: 1,
        state: 'accepted',
        providerIdentity: {
          provider: 'codex',
          threadId: 't',
          turnId: `turn-${reviewClientId}`,
          ordinal: 1
        }
      })
      await journal.appendItem(
        { provider: 'codex', threadId: 't', turnId: `turn-${reviewClientId}`, ordinal: 0 },
        {
          kind: 'turn',
          turnId: `turn-${reviewClientId}`,
          state: 'completed',
          outcome: 'success',
          userItemId: `orca:${reviewClientId}`
        },
        { fence: 1, ownerFence: 1, turnScope: { kind: 'thread' } }
      )
      const observedSummary: AgentSessionStatusSummary = {
        sessionId,
        workspaceId: h.recordsById.get(sessionId)!.location.workspaceId,
        agent: 'codex',
        status: 'idle',
        latestPrompt: normalizePromptField(FINISH_REVIEW_PROMPT),
        runtimePermission: null,
        lastAssistantMessage: 'ALL_COMPLETE',
        turnOutcome: 'success',
        statusStartedAt: dispatchedAt,
        updatedAt: dispatchedAt
      }
      savedStatus.observe(observedSummary)
      await savedStatus.drain()

      if (sessionId === concurrentAgentId) {
        const userBody = {
          kind: 'message' as const,
          role: 'user' as const,
          blocks: [{ type: 'text' as const, text: 'Wait, I still have one more follow-up' }]
        }
        await journal.appendSubmission({
          clientMessageId: 'user-followup-1',
          fence: 1,
          origin: 'client',
          body: userBody,
          payloadFingerprint: agentSessionSendBodyFingerprint(sessionId, userBody)
        })
        await journal.resolveDispatch({
          clientMessageId: 'user-followup-1',
          fence: 1,
          state: 'accepted',
          providerIdentity: {
            provider: 'codex',
            threadId: 't',
            turnId: 'turn-followup-1',
            ordinal: 1
          }
        })
      }

      h.setClock(SWEEP_TEST_NOW + 5000)
      return {
        kind: 'answered',
        reply: 'ALL_COMPLETE',
        verdict: parseFinishReviewReply('ALL_COMPLETE'),
        reviewTurn: { clientMessageId: reviewClientId }
      }
    })

    const deps = {
      ...h.deps,
      ensureHost: async () => journalHost,
      hasPostReviewActivity: (
        host: FinishReviewHost,
        sessionId: string,
        reviewTurn: { clientMessageId: string }
      ) => hasPostReviewJournalActivity(host, sessionId, reviewTurn),
      readChatArchive: (chatId: string) => readChatArchiveRecord(chatId, forkStore),
      archiveChat: (
        sessionId: string,
        chatId: string,
        options?: Parameters<typeof h.deps.archiveChat>[2]
      ) =>
        archiveChatSessionAuthorized(fakeRuntime, sessionId, {
          store: forkStore,
          chatId,
          now: h.deps.now(),
          ...(options?.admitArchive ? { admitArchive: options.admitArchive } : {}),
          resetHomeChat: (botId, resetOptions) => homeChats.reset(botId, resetOptions)
        })
    }

    const run = await runStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, deps)
    const byId = new Map(run.chats.map((chat) => [chat.chatId, chat]))

    const persistedCleanPrompt = h.recordsById.get(cleanHomeId)?.lastTurn?.prompt ?? ''
    expect(persistedCleanPrompt.length).toBeLessThan(FINISH_REVIEW_PROMPT.length)
    expect(persistedCleanPrompt).not.toBe(FINISH_REVIEW_PROMPT)

    expect(byId.get(cleanHomeId)).toMatchObject({
      outcome: 'confirmed_autoarchived',
      isHomeChat: true,
      archiveConfirmation: {
        attempted: true,
        confirmed: true,
        archivedAfterReadback: true,
        chatId: cleanHomeId,
        sessionId: cleanHomeId,
        archivedAt: SWEEP_TEST_NOW + 5000
      }
    })
    expect(closedSessions).toEqual([cleanHomeId])
    expect(createdHomeSessions).toHaveLength(1)
    expect(builderHomeSessionId).toBe(createdHomeSessions[0])
    expect(builderHomeSessionId).not.toBe(cleanHomeId)
    expect(readChatArchiveRecord(cleanHomeId, forkStore)).toEqual({
      archivedAt: SWEEP_TEST_NOW + 5000,
      sessionId: cleanHomeId
    })

    expect(byId.get(concurrentAgentId)).toMatchObject({
      outcome: 'skipped',
      skipReason: 'concurrent_activity',
      archiveConfirmation: { attempted: false, confirmed: false, archivedAfterReadback: false }
    })
    expect(readChatArchiveRecord(concurrentAgentId, forkStore)).toBeNull()
    expect(run.counts).toMatchObject({
      totalAccounted: 2,
      dispatched: 2,
      confirmed_autoarchived: 1,
      skipped: 1,
      skippedBeforeArchive: 1
    })
  })

  it('rejects archive readback with wrong sessionId or stale archivedAt as archive_confirmation_mismatch', async () => {
    const wrongSessionChatId = 'aaaaaaa7-7777-4777-8777-777777777771'
    const staleTimestampChatId = 'aaaaaaa8-8888-4888-8888-888888888882'
    const dormantAt = SWEEP_TEST_NOW - 20 * HOUR_MS
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: wrongSessionChatId,
        workspaceId: 'wt-wrong-session',
        workspaceKind: 'git-worktree',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: staleTimestampChatId,
        workspaceId: 'wt-stale-ts',
        workspaceKind: 'git-worktree',
        lastActiveAt: dormantAt + 1000
      })
    ])

    h.archiveChat.mockImplementation(async (sessionId, chatId) => {
      if (chatId === wrongSessionChatId) {
        h.archives.set(chatId, { archivedAt: SWEEP_TEST_NOW, sessionId: 'other-session-id' })
        return { sessionId, chatId, archivedAt: SWEEP_TEST_NOW }
      }
      h.archives.set(chatId, { archivedAt: 1, sessionId })
      return { sessionId, chatId, archivedAt: SWEEP_TEST_NOW }
    })

    const run = await runStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    const byId = new Map(run.chats.map((chat) => [chat.chatId, chat]))
    for (const id of [wrongSessionChatId, staleTimestampChatId]) {
      expect(byId.get(id)).toMatchObject({
        outcome: 'failed',
        error: { code: 'archive_confirmation_mismatch' },
        archiveConfirmation: {
          attempted: true,
          confirmed: false,
          archivedAfterReadback: false,
          mismatch: expect.stringContaining('mismatch')
        }
      })
    }
    expect(run.counts).toMatchObject({
      confirmed_autoarchived: 0,
      failed: 2,
      totalAccounted: 2
    })
  })

  it('counts dispatched=0 when executeNativeFinishReview fails before send (lost lease)', async () => {
    const targetId = 'fffffff9-9999-4999-8999-999999999999'
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: targetId,
        workspaceId: 'wt-lease-lost',
        workspaceKind: 'git-worktree',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS
      })
    ])

    let sendCalls = 0
    const leaseLostHostStub = {
      subscribeTurnCompletions: () => () => undefined,
      send: async () => {
        sendCalls += 1
        throw new Error('should not reach send')
      },
      deps: {
        store: {
          getConversation: () => ({ currentFence: 1 }),
          requireWritableRecord: () => {
            throw new Error('agent_session_not_writable: lease lost')
          }
        }
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: executeNativeFinishReview throws in requireWritableRecord before touching any other host method.
    const leaseLostHost = leaseLostHostStub as unknown as FinishReviewHost

    h.executeReview.mockImplementation((_host, sessionId, options) =>
      executeNativeFinishReview(leaseLostHost, sessionId, options)
    )

    const run = await runStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    expect(sendCalls).toBe(0)
    expect(run.chats[0]).toMatchObject({
      outcome: 'failed',
      error: { code: 'agent_session_not_writable' }
    })
    expect(run.counts).toMatchObject({
      totalAccounted: 1,
      dispatched: 0,
      failed: 1,
      confirmed_autoarchived: 0
    })
  })

  it('authorizes callers before calling ensureHost across preview, run, start, and status', async () => {
    const otherBot = {
      kind: 'bot' as const,
      botId: BUILDER_BOT_ID,
      sessionId: BUILDER_CHAT,
      agent: false
    }
    const registry = createStatusSweepRunRegistry()
    const h = createSweepFixtureHarness()
    let ensureHostCalls = 0
    const deps = {
      ...h.deps,
      ensureHost: async () => {
        ensureHostCalls += 1
        return null
      }
    }

    await expect(previewStatusSweep(UNUSED_RUNTIME, otherBot, {}, deps)).rejects.toThrow(
      FORK_STATUS_SWEEP_UNAUTHORIZED
    )
    await expect(runStatusSweep(UNUSED_RUNTIME, otherBot, {}, deps)).rejects.toThrow(
      FORK_STATUS_SWEEP_UNAUTHORIZED
    )
    expect(() => registry.start(UNUSED_RUNTIME, otherBot, {}, deps)).toThrow(
      FORK_STATUS_SWEEP_UNAUTHORIZED
    )
    await expect(registry.status(UNUSED_RUNTIME, otherBot, {}, deps)).rejects.toThrow(
      FORK_STATUS_SWEEP_UNAUTHORIZED
    )
    expect(ensureHostCalls).toBe(0)
  })

  it('tracks multi-chat serial sweeps with bounded polling, rejects overlapping runs, and preserves final reports', async () => {
    const chat1 = '12121212-1111-4111-8111-111111111111'
    const chat2 = '12121212-2222-4222-8222-222222222222'
    const chat3 = '12121212-3333-4333-8333-333333333333'
    const dormantAt = SWEEP_TEST_NOW - 20 * HOUR_MS
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: chat1,
        workspaceId: 'wt-s1',
        workspaceKind: 'git-worktree',
        lastActiveAt: dormantAt
      }),
      makeSweepFixtureRecord({
        sessionId: chat2,
        workspaceId: 'wt-s2',
        workspaceKind: 'git-worktree',
        lastActiveAt: dormantAt + 1000
      }),
      makeSweepFixtureRecord({
        sessionId: chat3,
        workspaceId: 'wt-s3',
        workspaceKind: 'git-worktree',
        lastActiveAt: dormantAt + 2000
      })
    ])

    const gates = new Map<string, () => void>()
    const startedResolvers = new Map<string, (release: () => void) => void>()
    const startedPromises = new Map<string, Promise<() => void>>()
    for (const id of [chat1, chat2, chat3]) {
      startedPromises.set(
        id,
        new Promise<() => void>((resolve) => {
          startedResolvers.set(id, resolve)
        })
      )
    }
    const startedIds: string[] = []
    h.executeReview.mockImplementation(async (_host, sessionId) => {
      startedIds.push(sessionId)
      await new Promise<void>((resolve) => {
        gates.set(sessionId, resolve)
        startedResolvers.get(sessionId)?.(resolve)
      })
      return {
        kind: 'answered',
        reply: 'ALL_COMPLETE',
        verdict: parseFinishReviewReply('ALL_COMPLETE'),
        reviewTurn: h.makeReviewTurn(sessionId)
      }
    })

    const registry = createStatusSweepRunRegistry()
    const started = registry.start(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    expect(started.status).toBe('running')

    expect(() => registry.start(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)).toThrow(
      STATUS_SWEEP_ALREADY_RUNNING
    )
    expect(() => registry.start(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)).toThrow(started.runId)

    const releaseChat1 = await startedPromises.get(chat1)!
    const wait1 = registry.status(
      UNUSED_RUNTIME,
      OWNER_CALLER,
      { runId: started.runId, afterRevision: started.revision, waitMs: 5000 },
      h.deps
    )
    releaseChat1()
    const afterChat1 = await wait1
    expect(afterChat1.revision).toBeGreaterThan(started.revision)

    const releaseChat2 = await startedPromises.get(chat2)!
    releaseChat2()
    const releaseChat3 = await startedPromises.get(chat3)!
    releaseChat3()

    let finalState = afterChat1
    while (finalState.status === 'running') {
      finalState = await registry.status(
        UNUSED_RUNTIME,
        OWNER_CALLER,
        { runId: started.runId, afterRevision: finalState.revision, waitMs: 5000 },
        h.deps
      )
    }

    expect(finalState.status).toBe('completed')
    expect(finalState.result?.runId).toBe(started.runId)
    expect(finalState.result?.counts).toMatchObject({
      totalAccounted: 3,
      dispatched: 3,
      confirmed_autoarchived: 3
    })
    expect(startedIds).toEqual([chat1, chat2, chat3])

    const retrievedAgain = await registry.status(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    expect(retrievedAgain.runId).toBe(started.runId)
    expect(retrievedAgain.result?.counts.confirmed_autoarchived).toBe(3)
  })

  it('prevents synchronous tracked runs (bots.fork.runStatusSweep path) from overlapping active tracked runs in either direction', async () => {
    const chatId = '13131313-1111-4111-8111-111111111111'
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: chatId,
        workspaceId: 'wt-n2',
        workspaceKind: 'git-worktree',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS
      })
    ])

    let releaseFirst: (() => void) | undefined
    const firstEntered = new Promise<void>((resolve) => {
      h.executeReview.mockImplementationOnce(async (_host, sessionId) => {
        resolve()
        await new Promise<void>((done) => {
          releaseFirst = done
        })
        return {
          kind: 'answered',
          reply: 'ALL_COMPLETE',
          verdict: parseFinishReviewReply('ALL_COMPLETE'),
          reviewTurn: h.makeReviewTurn(sessionId)
        }
      })
    })

    const registry = createStatusSweepRunRegistry()
    const started = registry.start(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    await firstEntered

    // A synchronous runStatusSweep call through the registry cannot overlap an active tracked run.
    await expect(registry.run(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)).rejects.toThrow(
      STATUS_SWEEP_ALREADY_RUNNING
    )
    expect(h.executeReview).toHaveBeenCalledTimes(1)

    releaseFirst?.()
    let settled = started
    while (settled.status === 'running') {
      settled = await registry.status(
        UNUSED_RUNTIME,
        OWNER_CALLER,
        { runId: started.runId, afterRevision: settled.revision, waitMs: 2000 },
        h.deps
      )
    }
    expect(settled.status).toBe('completed')

    // Reverse direction: while a synchronous registry.run is active, start() and a second run() are refused.
    h.archives.clear()
    h.setClock(SWEEP_TEST_NOW + 20 * HOUR_MS)
    let releaseSync: (() => void) | undefined
    const syncEntered = new Promise<void>((resolve) => {
      h.executeReview.mockImplementationOnce(async (_host, sessionId) => {
        resolve()
        await new Promise<void>((done) => {
          releaseSync = done
        })
        return {
          kind: 'answered',
          reply: 'ALL_COMPLETE',
          verdict: parseFinishReviewReply('ALL_COMPLETE'),
          reviewTurn: h.makeReviewTurn(sessionId)
        }
      })
    })

    const syncRunPromise = registry.run(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)
    await syncEntered

    expect(() => registry.start(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)).toThrow(
      STATUS_SWEEP_ALREADY_RUNNING
    )
    await expect(registry.run(UNUSED_RUNTIME, OWNER_CALLER, {}, h.deps)).rejects.toThrow(
      STATUS_SWEEP_ALREADY_RUNNING
    )

    releaseSync?.()
    const syncResult = await syncRunPromise
    expect(syncResult.runId).toMatch(/^[0-9a-f-]{36}$/i)
    expect(syncResult.counts.confirmed_autoarchived).toBe(1)
  })

  it('degrades remote-host discovery failures to remote_host_inventory_unavailable without aborting preview, run, or partial source discovery', async () => {
    const localChatId = '14141414-1111-4111-8111-111111111111'
    const h = createSweepFixtureHarness([
      makeSweepFixtureRecord({
        sessionId: localChatId,
        workspaceId: 'wt-local-n3',
        workspaceKind: 'git-worktree',
        lastActiveAt: SWEEP_TEST_NOW - 20 * HOUR_MS
      })
    ])
    const throwingDeps = {
      ...h.deps,
      listRemoteHosts: async () => {
        throw new Error('ssh registry crashed')
      }
    }

    const preview = await previewStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, throwingDeps)
    expect(preview.inventory.eligible).toBe(1)
    expect(preview.unavailableScopes).toContainEqual({
      scope: 'remote_hosts',
      code: 'remote_host_inventory_unavailable',
      reason: expect.stringContaining('ssh registry crashed')
    })

    const run = await runStatusSweep(UNUSED_RUNTIME, OWNER_CALLER, {}, throwingDeps)
    expect(run.counts.confirmed_autoarchived).toBe(1)
    expect(run.unavailableScopes).toContainEqual({
      scope: 'remote_hosts',
      code: 'remote_host_inventory_unavailable',
      reason: expect.stringContaining('ssh registry crashed')
    })

    // Real listConfiguredRemoteHosts isolates individual throwing sub-sources and retains healthy ones.
    const partialRuntimeStub = {
      requireStore: () => ({
        getSshTargets: () => [{ id: 'box-ok', label: 'Healthy SSH Box' }],
        getRepos: () => {
          throw new Error('repos table locked')
        },
        getProjectHostSetups: () => {
          throw new Error('host setups corrupt')
        }
      })
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: listConfiguredRemoteHosts only reads runtime.requireStore().
    const partialRuntime = partialRuntimeStub as unknown as OrcaRuntimeService
    const partial = await listConfiguredRemoteHosts(partialRuntime)
    expect(partial.hosts).toContainEqual({
      hostId: 'ssh:box-ok',
      label: 'Healthy SSH Box',
      kind: 'ssh_host'
    })
    expect(partial.unavailableReason).toContain('repos unavailable (repos table locked)')
    expect(partial.unavailableReason).toContain(
      'project host setups unavailable (host setups corrupt)'
    )
  })
})
