import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { archivedChatRedriveMailboxes } from './fork-status-sweep-coordinator-guard'
import {
  BotChatCloseRefusedError,
  closeBotSession,
  runtimeBotChats,
  type BotChatResetOptions
} from '../bots/bot-chat-session'
import type {
  StructuredAgentSessionCloseAdmit,
  StructuredAgentSessionCloseWork
} from '../native-chat/agent-session-wire/termination/structured-agent-session-close-work'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'

const KIND = 'chat-archive'

export type StoredChatArchive = {
  archivedAt: number
  sessionId: string
}

function isStoredArchive(value: unknown): value is StoredChatArchive {
  return (
    typeof value === 'object' &&
    value !== null &&
    'archivedAt' in value &&
    typeof value.archivedAt === 'number' &&
    'sessionId' in value &&
    typeof value.sessionId === 'string'
  )
}

function activeStore(store?: ForkStore): ForkStore | null {
  if (store) {
    return store
  }
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

export function readChatArchiveRecord(chatId: string, store?: ForkStore): StoredChatArchive | null {
  const resolved = activeStore(store)
  if (!resolved) {
    return null
  }
  const value = resolved.read(KIND, chatId)
  return isStoredArchive(value) ? value : null
}

export function isChatArchived(chatId: string, store?: ForkStore): boolean {
  return readChatArchiveRecord(chatId, store) !== null
}

export function listArchivedChatIds(store?: ForkStore): string[] {
  const resolved = activeStore(store)
  if (!resolved) {
    return []
  }
  return resolved
    .list(KIND)
    .filter((entry) => isStoredArchive(entry.value))
    .map((entry) => entry.key)
}

export function archiveChatRecord(
  store: ForkStore,
  chatId: string,
  sessionId: string,
  now = Date.now()
): void {
  const record: StoredChatArchive = { archivedAt: now, sessionId }
  store.write(KIND, chatId, record)
  notifyForkBotsChanged()
}

export function unarchiveChatRecord(store: ForkStore, chatId: string): void {
  store.delete(KIND, chatId)
  notifyForkBotsChanged()
}

export type ArchiveAbortSkipReason =
  | 'already_archived'
  | 'concurrent_activity'
  | 'coordinator_run_active'

export type ArchiveAdmitVerdict = 'admit' | ArchiveAbortSkipReason

export class ArchiveAbortedByActivityError extends Error {
  readonly skipReason: ArchiveAbortSkipReason

  constructor(skipReason: ArchiveAbortSkipReason, message: string) {
    super(message)
    this.name = 'ArchiveAbortedByActivityError'
    this.skipReason = skipReason
  }
}

/** Archives a chat after caller authorization has already been verified by the entry point. */
export async function archiveChatSessionAuthorized(
  runtime: OrcaRuntimeService,
  sessionId: string,
  options?: {
    store?: ForkStore
    chatId?: string
    now?: number
    /** Re-evaluated inside the chat's host serialization + journal read-in-order lane right before
     *  stopping/closing the session and committing the archive record. */
    admitArchive?: (work: StructuredAgentSessionCloseWork) => Promise<ArchiveAdmitVerdict>
    /** Synchronous final guard inside the session lane right before writing the archive record. */
    confirmArchiveCommitInLane?: () => ArchiveAdmitVerdict
    resetHomeChat?: (botId: string, resetOptions?: BotChatResetOptions) => Promise<string>
  }
): Promise<{ sessionId: string; chatId: string; archivedAt: number }> {
  const resolve = createChatOrcaSessionIdResolver()
  const chatId = options?.chatId ?? resolve(sessionId)
  const store = options?.store ?? getActiveForkStore()
  const archivedAt = options?.now ?? Date.now()
  const homeOwner = runtime.bots.list().find((bot) => {
    if (!bot.chatSessionId) {
      return false
    }
    return (
      bot.chatSessionId === sessionId ||
      bot.chatSessionId === chatId ||
      resolve(bot.chatSessionId) === chatId
    )
  })

  // Keep coordinator Runs bound on archive (reversible via unarchive) and redrive direct, Run, and Dispatch mailboxes so queued/unread mail settles visibly.
  const settleArchivedMail = (): void => {
    if (typeof runtime.deliverPendingMessagesForHandle !== 'function') {
      return
    }
    const db =
      typeof runtime.getExistingOrchestrationDb === 'function'
        ? runtime.getExistingOrchestrationDb()
        : typeof runtime.getOrchestrationDb === 'function'
          ? runtime.getOrchestrationDb()
          : null
    for (const address of archivedChatRedriveMailboxes(db, chatId, sessionId)) {
      runtime.deliverPendingMessagesForHandle(address)
    }
  }

  if (options?.admitArchive) {
    let refusalReason: ArchiveAbortSkipReason | null = null
    let admitEvaluated = false
    let archiveCommittedInLane = false
    let homeSwitched = false
    const commitArchiveInLane = (): void | false => {
      const verdict = options.confirmArchiveCommitInLane?.() ?? 'admit'
      if (verdict !== 'admit') {
        refusalReason = verdict
        return false
      }
      archiveChatRecord(store, chatId, sessionId, archivedAt)
      archiveCommittedInLane = true
    }
    const admitClose: StructuredAgentSessionCloseAdmit = async (work) => {
      admitEvaluated = true
      const verdict = await options.admitArchive!(work)
      if (verdict !== 'admit') {
        refusalReason = verdict
        return false
      }
      return true
    }

    if (homeOwner) {
      const botMovedToNewHome = (): boolean => {
        if (homeSwitched) {
          return true
        }
        const latest = runtime.bots.list().find((bot) => bot.id === homeOwner.id)
        return (
          latest !== undefined &&
          latest.chatSessionId !== null &&
          latest.chatSessionId !== homeOwner.chatSessionId &&
          latest.chatSessionId !== sessionId &&
          latest.chatSessionId !== chatId
        )
      }
      const resetHome =
        options.resetHomeChat ??
        ((botId: string, resetOptions?: BotChatResetOptions) =>
          runtimeBotChats(runtime).reset(botId, resetOptions))
      try {
        await resetHome(homeOwner.id, {
          expectedSessionId: sessionId,
          admitClose,
          openForAdmit: true,
          afterStoppedInLane: commitArchiveInLane,
          onHomeSwitched: () => {
            homeSwitched = true
          }
        })
      } catch (error) {
        if (refusalReason !== null || error instanceof BotChatCloseRefusedError) {
          throw new ArchiveAbortedByActivityError(
            refusalReason ?? 'concurrent_activity',
            error instanceof Error
              ? error.message
              : 'Home Chat archive refused by concurrent activity.'
          )
        }
        if (archiveCommittedInLane && !botMovedToNewHome()) {
          unarchiveChatRecord(store, chatId)
        } else if (archiveCommittedInLane) {
          settleArchivedMail()
        }
        throw error
      }
      if (!admitEvaluated) {
        if (archiveCommittedInLane && !botMovedToNewHome()) {
          unarchiveChatRecord(store, chatId)
        }
        throw new ArchiveAbortedByActivityError(
          'concurrent_activity',
          'Home Chat archive admission guard did not execute in the session lane.'
        )
      }
    } else {
      const closed = await closeBotSession(runtime, sessionId, {
        admitClose,
        openForAdmit: true,
        afterStoppedInLane: commitArchiveInLane
      })
      if (refusalReason !== null || closed.refusedByAdmission) {
        throw new ArchiveAbortedByActivityError(
          refusalReason ?? 'concurrent_activity',
          closed.reason ?? 'Chat archive refused by concurrent activity.'
        )
      }
      if (!closed.stopped) {
        throw new Error(`chat_close_failed: ${closed.reason ?? 'unknown'}`)
      }
      if (!admitEvaluated) {
        throw new ArchiveAbortedByActivityError(
          'concurrent_activity',
          'Chat archive admission guard did not execute in the session lane.'
        )
      }
    }

    if (!archiveCommittedInLane) {
      throw new Error(
        'archive_commit_not_executed: Chat archive record did not commit inside the session lane.'
      )
    }
    settleArchivedMail()
    return { sessionId, chatId, archivedAt }
  }

  await (homeOwner
    ? (options?.resetHomeChat ?? ((botId: string) => runtimeBotChats(runtime).reset(botId)))(
        homeOwner.id
      )
    : closeBotSession(runtime, sessionId))
  archiveChatRecord(store, chatId, sessionId, archivedAt)
  settleArchivedMail()
  return { sessionId, chatId, archivedAt }
}

export async function archiveChatSession(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  sessionId: string
): Promise<{ sessionId: string; chatId: string }> {
  assertForkOwner(caller, 'archiving a chat')
  const { chatId } = await archiveChatSessionAuthorized(runtime, sessionId)
  return { sessionId, chatId }
}

export function unarchiveChatSession(
  caller: ForkCaller,
  sessionId: string
): { sessionId: string; archived: false } {
  assertForkOwner(caller, 'unarchiving a chat')
  const resolve = createChatOrcaSessionIdResolver()
  const chatId = resolve(sessionId)
  const store = getActiveForkStore()
  unarchiveChatRecord(store, chatId)
  if (chatId !== sessionId) {
    unarchiveChatRecord(store, sessionId)
  }
  return { sessionId, archived: false }
}
