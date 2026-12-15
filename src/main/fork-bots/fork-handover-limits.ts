// Plan 8.3: Orca records how deep a bot request sits in its chain but never compared it. A chain now
// stops at a maximum depth and at a budget of handovers per original request; the bot at the limit is
// told to stop and ask its owner. The budget counts every request under the original one, so a chain
// cannot reset it by continuing after a usage limit or through a worker.
import { NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE } from '../../shared/native-chat/transcript/continuation/native-chat-usage-limit-cut'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import type { BotActingTurn } from '../bots/bot-request-asker'
import type { BotRequestPurpose } from '../bots/bot-request-policy'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'

/** Hops from the original request: owner → leader is 1, leader → a bot that reports to it is 2. */
export const MAX_HANDOVER_DEPTH = 4
/** Handoffs and questions under one original request, every bot's together. */
export const MAX_HANDOVERS_PER_REQUEST = 12
export const MAX_VERIFIED_HANDOVERS_PER_REQUEST = 48

export const HANDOVER_DEPTH_LIMIT = 'handover_depth_limit'
export const HANDOVER_BUDGET_LIMIT = 'handover_budget_limit'

/** Where a request sits: its hop and the key of the original request it belongs to. */
export type HandoverPlace = { depth: number; rootKey: string | null }

/** The sending side as Orca read it: its chat, its turn, and the worker's Dispatch when a worker sends. */
export type HandoverSender = {
  sessionId: string | null
  turn: Pick<BotActingTurn, 'requestIds' | 'request'>
  worker?: string
}

function rowOf(value: unknown): { rootKey: string; depth: number; received: boolean } | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const rootKey = 'root_key' in value ? value.root_key : null
  const depth = 'depth' in value ? value.depth : null
  const received = 'received' in value ? value.received : null
  return typeof rootKey === 'string' && typeof depth === 'number'
    ? { rootKey, depth, received: received === 1 }
    : null
}

/** The newest handoff or question this chat sent or took, as the chain the chat is in now. */
function chatChain(db: OrchestrationDb, sessionId: string): HandoverPlace | null {
  if (!isOrcaSessionId(sessionId)) {
    return null
  }
  const address = formatOrcaSessionAddress(sessionId)
  const row = rowOf(
    db.db
      .prepare(
        `SELECT r.root_key, r.depth, m.to_handle = ? AS received
         FROM bot_requests r JOIN messages m ON m.id = r.message_id
         WHERE (m.to_handle = ? OR m.from_handle = ?) AND r.purpose != 'status'
         ORDER BY r.created_at DESC, r.rowid DESC LIMIT 1`
      )
      .get(address, address, address)
  )
  // A request the chat took is at its depth; one it sent sits one past the chat's own place.
  return row
    ? { rootKey: row.rootKey, depth: (row.received ? row.depth : row.depth - 1) + 1 }
    : null
}

/** The chain a send belongs to. A turn woken by a request already continues that request's chain. A
 *  worker's send, and a turn Orca opened to continue after a usage limit, name no request of their own:
 *  they continue the chain their chat is in, and a worker with none keeps one chain of its own. */
export function continuedHandoverPlace(
  db: OrchestrationDb,
  sender: HandoverSender,
  read: HandoverPlace
): HandoverPlace {
  const continues =
    sender.worker !== undefined || sender.turn.request === NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE
  if (sender.turn.requestIds.length > 0 || !continues || !sender.sessionId) {
    return read
  }
  const carried = chatChain(db, sender.sessionId)
  if (carried) {
    return carried
  }
  return sender.worker !== undefined
    ? { depth: read.depth, rootKey: `dispatch:${sender.worker}` }
    : read
}

function handoversUnder(db: OrchestrationDb, rootKey: string): number {
  const row: unknown = db.db
    .prepare(`SELECT COUNT(*) AS n FROM bot_requests WHERE root_key = ? AND purpose != 'status'`)
    .get(rootKey)
  return typeof row === 'object' && row !== null && 'n' in row && typeof row.n === 'number'
    ? row.n
    : 0
}

/** Refuses a handoff or question past the chain's depth or its budget. Status brings no job and holds
 *  no place, so it is never refused here. */
export function assertHandoverWithinLimits(
  db: OrchestrationDb,
  place: HandoverPlace,
  purpose: BotRequestPurpose,
  options?: { verified?: boolean; targetBotId: string }
): void {
  if (purpose === 'status') {
    return
  }
  const stop =
    'Nothing was sent. Do not hand this work on again: finish what you can yourself, then tell your owner where it stands and ask them how to continue.'
  if (place.depth > MAX_HANDOVER_DEPTH) {
    throw new OrchestrationError(
      HANDOVER_DEPTH_LIMIT,
      `This request is already ${place.depth - 1} handovers deep, Orca's limit for one chain. ${stop}`
    )
  }
  const limit =
    options?.verified || place.rootKey?.startsWith('verified-owner:')
      ? MAX_VERIFIED_HANDOVERS_PER_REQUEST
      : MAX_HANDOVERS_PER_REQUEST
  if (place.rootKey !== null && handoversUnder(db, place.rootKey) >= limit) {
    throw new OrchestrationError(
      HANDOVER_BUDGET_LIMIT,
      `Your owner's original request has used all ${limit} handovers Orca allows for one request. ${stop}`
    )
  }
  if (purpose === 'handoff' && options && place.rootKey?.startsWith('verified-owner:')) {
    const seen = db.db
      .prepare('SELECT 1 FROM bot_requests WHERE root_key = ? AND from_bot_id = ? LIMIT 1')
      .get(place.rootKey, options.targetBotId)
    if (seen) {
      throw new OrchestrationError('handover_loop', `That bot already passed this work on. ${stop}`)
    }
  }
}
