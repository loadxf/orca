import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { closeBotSession, runtimeBotChats } from '../bots/bot-chat-session'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'

const KIND = 'chat-archive'

type StoredArchive = {
  archivedAt: number
  sessionId: string
}

function isStoredArchive(value: unknown): value is StoredArchive {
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

export function isChatArchived(chatId: string, store?: ForkStore): boolean {
  const resolved = activeStore(store)
  if (!resolved) {
    return false
  }
  return isStoredArchive(resolved.read(KIND, chatId))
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
  const record: StoredArchive = { archivedAt: now, sessionId }
  store.write(KIND, chatId, record)
  notifyForkBotsChanged()
}

export function unarchiveChatRecord(store: ForkStore, chatId: string): void {
  store.delete(KIND, chatId)
  notifyForkBotsChanged()
}

export async function archiveChatSession(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  sessionId: string
): Promise<{ sessionId: string; chatId: string }> {
  assertForkOwner(caller, 'archiving a chat')
  const resolve = createChatOrcaSessionIdResolver()
  const chatId = resolve(sessionId)
  const store = getActiveForkStore()
  const homeOwner = runtime.bots
    .list()
    .find((bot) => bot.chatSessionId === sessionId || bot.chatSessionId === chatId)
  await (homeOwner
    ? runtimeBotChats(runtime).reset(homeOwner.id)
    : closeBotSession(runtime, sessionId))
  archiveChatRecord(store, chatId, sessionId)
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
