// Which chats carry a bot's caller token (fork-caller-tokens.ts), kept in the fork store so a chat
// relaunched after a restart gets its token again. Only the chats Orca's bots runtime starts for a
// bot are recorded, plus its current Chat: a chat another caller opens in a bot's home is not the bot.
import type { Bot } from '../../shared/bot-types'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { forkCallerTokens, type ForkCallerGrant } from './fork-caller-tokens'
import { recordAssistantChatKind } from '../fork-assistant/assistant-chat-kind'
// The assistant's Home chat is the owner's (plan 3.2); bot-chat-session.ts takes it from here.
export { yoursChat } from '../fork-assistant/assistant-chat-kind'

const KIND = 'session-caller-grant'
/** Bots start a chat per automation run, so the grants least recently launched fall out past this;
 *  a chat that lost its grant is refused gated commands, never given another bot's. */
const MAX_GRANTS = 1_000
/** A launch refreshes its grant's age at most this often, so launches rarely rewrite the store. */
const TOUCH_AFTER_MS = 24 * 60 * 60 * 1000

type StoredGrant = { botId: string; agent: boolean; at: number }

function isStoredGrant(value: unknown): value is StoredGrant {
  return (
    typeof value === 'object' &&
    value !== null &&
    'botId' in value &&
    typeof value.botId === 'string' &&
    'agent' in value &&
    typeof value.agent === 'boolean' &&
    'at' in value &&
    typeof value.at === 'number'
  )
}

function prune(store: ForkStore): void {
  const all = store.list(KIND)
  if (all.length <= MAX_GRANTS) {
    return
  }
  const age = (value: unknown): number => (isStoredGrant(value) ? value.at : 0)
  const oldestFirst = [...all].sort((left, right) => age(left.value) - age(right.value))
  for (const record of oldestFirst.slice(0, all.length - MAX_GRANTS)) {
    store.delete(KIND, record.key)
  }
}

export function recordForkSessionGrant(
  store: ForkStore,
  grant: ForkCallerGrant,
  now = Date.now()
): void {
  const stored: StoredGrant = { botId: grant.botId, agent: grant.agent, at: now }
  store.write(KIND, grant.sessionId, stored)
  prune(store)
}

export function readForkSessionGrant(store: ForkStore, sessionId: string): ForkCallerGrant | null {
  const value = store.read(KIND, sessionId)
  return isStoredGrant(value) ? { botId: value.botId, sessionId, agent: value.agent } : null
}

/** The grant a launching chat gets: its own, or its `/clear` root's (`chatOf`), refreshed in age. */
export function forkSessionGrantAtLaunch(
  store: ForkStore,
  sessionId: string,
  chatOf: (sessionId: string) => string,
  now = Date.now()
): ForkCallerGrant | null {
  const root = chatOf(sessionId)
  const key = store.read(KIND, sessionId) !== undefined ? sessionId : root
  const value = store.read(KIND, key)
  if (!isStoredGrant(value)) {
    return null
  }
  if (now - value.at > TOUCH_AFTER_MS) {
    store.write(KIND, key, { ...value, at: now })
  }
  return { botId: value.botId, sessionId, agent: value.agent }
}

/** A chat the bots runtime starts for the bot, recorded before it first launches. */
export function recordBotChatGrant(sessionId: string, botId: string): void {
  try {
    recordForkSessionGrant(getActiveForkStore(), { botId, sessionId, agent: false })
    // Plan 6.1: an assistant chat nobody recorded as the owner's is an outside chat.
    recordAssistantChatKind(sessionId, botId, 'outside')
  } catch (error) {
    console.warn(
      "[fork-bots] a bot chat's caller grant could not be recorded; the chat is refused gated commands",
      sessionId,
      error
    )
  }
}

/** Every chat launch: a recorded chat of a bot that still exists gets its token. A bot's current
 *  Chat, which only the bots runtime sets, is recorded here if it is not yet (older chats). */
export function mintForkCallerTokenAtLaunch(
  sessionId: string,
  liveBot: (botId: string) => boolean,
  homeBot: Pick<Bot, 'id' | 'chatSessionId'> | null
): ForkCallerGrant | null {
  let store: ForkStore
  try {
    store = getActiveForkStore()
  } catch (error) {
    console.warn('[fork-bots] no fork store: this chat launches with no caller token', error)
    return null
  }
  if (homeBot?.chatSessionId === sessionId && !readForkSessionGrant(store, sessionId)) {
    recordForkSessionGrant(store, { botId: homeBot.id, sessionId, agent: false })
  }
  const grant = forkSessionGrantAtLaunch(store, sessionId, createChatOrcaSessionIdResolver())
  if (grant && liveBot(grant.botId)) {
    forkCallerTokens.mint(grant)
  }
  return grant
}

/** A worker's chat, before it launches: the bot its start proved (fork-caller-tokens.ts), kept so
 *  the worker keeps its token after a restart or a switch to another model. */
export function grantDispatchWorker(dispatchId: string, sessionId: string): void {
  const grant = forkCallerTokens.mintForDispatchWorker(dispatchId, sessionId)
  if (!grant) {
    return
  }
  try {
    recordForkSessionGrant(getActiveForkStore(), grant)
  } catch (error) {
    console.warn(
      "[fork-bots] a worker's caller grant could not be kept; after a relaunch it is refused gated commands",
      sessionId,
      error
    )
  }
}

/** A chat continued in a new record (plan 5.7) keeps the old record's grant, read before it closes. */
export function carrySessionGrant(
  store: ForkStore,
  from: ForkCallerGrant | null,
  to: string
): void {
  if (from) {
    recordForkSessionGrant(store, { ...from, sessionId: to })
  }
}

function dropGrants(which: string, matches: (key: string, value: unknown) => boolean): void {
  let store: ForkStore
  try {
    store = getActiveForkStore()
  } catch (error) {
    console.warn(`[fork-bots] no fork store: ${which} grants stay recorded`, error)
    return
  }
  for (const record of store.list(KIND)) {
    if (matches(record.key, record.value)) {
      store.delete(KIND, record.key)
    }
  }
}

/** A chat the bots runtime replaced (`/new`, an agent change, a model switch) is never the bot again. */
export function retireChatGrant(sessionId: string): void {
  forkCallerTokens.revokeSession(sessionId)
  dropGrants('a replaced chat', (key) => key === sessionId)
}

/** A deleted bot: its tokens stop working and its chats' grants are dropped. */
export function revokeBotGrants(botId: string): void {
  forkCallerTokens.revokeBot(botId)
  dropGrants("a deleted bot's", (_key, value) => isStoredGrant(value) && value.botId === botId)
}
