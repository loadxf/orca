// Where a new bot request sits in its chain, kept on its record for tracing: a turn a request woke
// continues that request's chain.
import { createHash } from 'node:crypto'
import type { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import {
  forkHandover,
  forkHandoverRecheck,
  type ForkHandoverSend
} from '../../../../../fork-bots/fork-handover'
import type { ActingSender } from './bot-recipient'

export type BotRequestChain = {
  /** The new request's hop: 1 from a person's turn, one past the deepest request that woke the turn. */
  depth: number
  /** The chain's key, its first waking request's; null for a send no turn names, which starts its own. */
  rootKey: string | null
  /** The sending turn, which with a send's target and text names that send; null when no turn does. */
  turnKey: string | null
  /** Fork (plan 8.2): the project the sending chat is filed under; null for none. */
  projectId: string | null
  /** Fork (plan 8.2, 8.3): the same rules again, run in step with storing the request. */
  recheck: (reserved: boolean) => void
}

/** Read from Orca's records of the waking requests, never from the sender's text. With `handover`,
 *  the fork's rules apply to the send: the project's bots only, and the chain's limits (fork-handover.ts). */
export function botRequestChain(
  db: OrchestrationDb,
  acting: Pick<ActingSender, 'sessionId' | 'turn' | 'worker'>,
  handover?: ForkHandoverSend
): BotRequestChain {
  const { sessionId, turn } = acting
  const turnKey = sessionId && turn.rootItemId ? `${sessionId}:${turn.rootItemId}` : null
  const parents = turn.requestIds.flatMap((id) => {
    const row = db.getBotRequest(id)
    return row ? [row] : []
  })
  const read =
    parents.length === 0
      ? { depth: 1, rootKey: handover?.verified?.rootKey ?? turnKey }
      : { depth: Math.max(...parents.map((row) => row.depth)) + 1, rootKey: parents[0].root_key }
  return {
    turnKey,
    ...(handover ? forkHandover(db, acting, read, handover) : { ...read, projectId: null }),
    recheck: (reserved) => {
      if (handover) {
        forkHandoverRecheck(db, acting, read, handover, reserved)
      }
    }
  }
}

/** One send: from this turn, to this bot, of this kind, with this text. */
export function botRequestSendKey(
  turnKey: string,
  toBotId: string,
  purpose: string,
  text: { subject: string; body?: string | null }
): string {
  const digest = createHash('sha256')
    .update(JSON.stringify([text.subject, text.body ?? '']))
    .digest('hex')
  return JSON.stringify([turnKey, toBotId, purpose, digest])
}
