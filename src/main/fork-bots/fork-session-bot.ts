// Which bot a chat session works for (plan 5.4): the bot's own chat runs in its home folder; an agent
// a bot's chat started is found through Orca's orchestration record of each worker's creator chat, at
// any depth, and through a chat that continued with another model (plan 5.7) to the chat it continued.
// All are durable, so the answer survives a restart.
import type { Bot } from '../../shared/bot-types'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { createBotLookupIndex } from '../../shared/bots/bot-lookup-index'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import {
  readAgentSessionRecordStore,
  type AgentSessionRecordReader
} from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { getActiveForkStore } from '../fork-store/fork-store'
import { MAX_CHAT_RECORDS, readChatContinuedFrom } from './fork-chat-continuation'

export type ForkSessionBot = {
  botId: string
  /** An agent the bot's chat started, not the bot's own chat. */
  agent: boolean
}

export type ForkSessionBotDeps = {
  bots: () => readonly (Pick<Bot, 'id' | 'name' | 'folderWorkspaceId'> &
    Partial<Pick<Bot, 'chatSessionId'>>)[]
  /** Null when the runtime has no orchestration database open. */
  db: () => OrchestrationDb | null
  records?: () => AgentSessionRecordReader | null
  /** The chat record a session continued from after a model switch; the fork store's by default. */
  continuedFrom?: (sessionId: string) => string | null
}

/** A worker of a worker of … a bot's chat; deeper chains are not followed. */
const MAX_CREATOR_HOPS = 8

/** The chat that started the newest worker run in this session, from its Dispatch row. */
function creatorOf(db: OrchestrationDb, sessionId: string): string | null {
  const row: unknown = db.db
    .prepare(
      `SELECT creator_orca_session_id AS creator FROM dispatch_contexts
       WHERE assignee_orca_session_id = ? AND creator_orca_session_id IS NOT NULL
       ORDER BY rowid DESC LIMIT 1`
    )
    .get(sessionId)
  return typeof row === 'object' &&
    row !== null &&
    'creator' in row &&
    typeof row.creator === 'string'
    ? row.creator
    : null
}

export type ForkSessionBotResolver = (sessionId: string) => ForkSessionBot | null

export function createForkSessionBotResolver(deps: ForkSessionBotDeps): ForkSessionBotResolver {
  const lookup = createBotLookupIndex(deps.bots)
  // An agent's bot never changes; a deleted bot drops out on the next read.
  const agents = new BoundedMap<string, string>({ maxEntries: 2_000 })
  const records = (): AgentSessionRecordReader | null =>
    (deps.records ?? readAgentSessionRecordStore)()
  const continuedFrom =
    deps.continuedFrom ?? ((id: string) => readChatContinuedFrom(getActiveForkStore(), id))
  /** The bot whose chat started this session's worker run, following workers of workers. */
  const starterBot = (sessionId: string, homeBot: (id: string) => string | null): string | null => {
    const known = agents.get(sessionId)
    if (known && lookup.hasId(known)) {
      return known
    }
    const db = deps.db()
    if (!db) {
      return null
    }
    const canonical = createChatOrcaSessionIdResolver(records())
    // A chat continued on another model is the chat it continued, whose Run named its creator. A
    // chain longer than any switch makes is refused, never read as no bot's.
    const originOf = (id: string): string => {
      let root = canonical(id)
      for (let hop = 0, from = continuedFrom(root); from; hop += 1) {
        if (hop >= MAX_CHAT_RECORDS) {
          throw new Error('fork_chat_chain_unreadable: this chat went on from too many records.')
        }
        root = canonical(from)
        from = continuedFrom(root)
      }
      return root
    }
    let current = originOf(sessionId)
    for (let hop = 0; hop < MAX_CREATOR_HOPS; hop += 1) {
      const creator = creatorOf(db, current)
      if (!creator) {
        return null
      }
      const next = originOf(creator)
      // A chat that dispatched work to itself started nothing.
      if (next === current) {
        return null
      }
      const bot = homeBot(creator) ?? homeBot(next)
      if (bot) {
        agents.set(sessionId, bot)
        return bot
      }
      current = next
    }
    return null
  }
  return (sessionId) => {
    const reader = records()
    const homeBot = (id: string): string | null =>
      lookup.byHome(reader?.getRecord(id)?.location.workspaceId)?.id ?? null
    const own = homeBot(sessionId)
    const starter = starterBot(sessionId, homeBot)
    // A worker run in its bot's own home is still its agent; work another bot's chat handed to a
    // bot's chat leaves that chat the bot's own.
    if (starter && (own === null || own === starter)) {
      return { botId: starter, agent: true }
    }
    return own ? { botId: own, agent: false } : null
  }
}

let active: { resolve: ForkSessionBotResolver; deps: ForkSessionBotDeps } | null = null

/** Installed with the bots wiring, so launch steps outside it can ask the same question. */
export function installForkSessionBots(deps: ForkSessionBotDeps): ForkSessionBotResolver {
  const resolve = createForkSessionBotResolver(deps)
  active = { resolve, deps }
  return resolve
}

/** Whether a chat's bot can be told yet: false until the chat host's wiring is installed. */
export function forkSessionBotsInstalled(): boolean {
  return active !== null
}

/** Host mail read for the same installation that resolved the bot. */
export function forkSessionOrchestrationDb(): OrchestrationDb | null {
  return active?.deps.db() ?? null
}

/** A bot's ongoing (Home) chat; null before the wiring is installed or when it has none. */
export function forkBotHomeChat(botId: string): string | null {
  return active?.deps.bots().find((entry) => entry.id === botId)?.chatSessionId ?? null
}

/** The session's bot with its current name; null before the wiring is installed or for no bot. */
export function forkBotOfSession(sessionId: string): (ForkSessionBot & { name: string }) | null {
  const found = active?.resolve(sessionId)
  const bot = found ? active?.deps.bots().find((entry) => entry.id === found.botId) : undefined
  return found && bot ? { ...found, name: bot.name } : null
}
