import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { closeBotSession, runtimeBotChats } from '../bots/bot-chat-session'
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

/** Archives a chat after caller authorization has already been verified by the entry point. */
export async function archiveChatSessionAuthorized(
  runtime: OrcaRuntimeService,
  sessionId: string,
  options?: {
    store?: ForkStore
    chatId?: string
    now?: number
    resetHomeChat?: (botId: string) => Promise<string>
    closeSession?: (sessionId: string) => Promise<unknown>
  }
): Promise<{ sessionId: string; chatId: string; archivedAt: number }> {
  const resolve = createChatOrcaSessionIdResolver()
  const chatId = options?.chatId ?? resolve(sessionId)
  const store = options?.store ?? getActiveForkStore()
  const archivedAt = options?.now ?? Date.now()
  const homeOwner = runtime.bots
    .list()
    .find((bot) => bot.chatSessionId === sessionId || bot.chatSessionId === chatId)
  await (homeOwner
    ? (options?.resetHomeChat ?? ((botId: string) => runtimeBotChats(runtime).reset(botId)))(
        homeOwner.id
      )
    : (options?.closeSession ?? ((id: string) => closeBotSession(runtime, id)))(sessionId))
  archiveChatRecord(store, chatId, sessionId, archivedAt)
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
