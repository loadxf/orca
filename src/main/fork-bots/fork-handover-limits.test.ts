// Plan section 15: a handover chain stops at its depth and at its budget, and continuing after a usage
// limit or through a worker does not reset the budget.
import { afterEach, describe, expect, it } from 'vitest'
import { NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE } from '../../shared/native-chat/transcript/continuation/native-chat-usage-limit-cut'
import type { BotActingTurn } from '../bots/bot-request-asker'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import { botRequestChain } from '../runtime/rpc/methods/orchestration/messaging/bot-request-chain'
import {
  assertHandoverWithinLimits,
  continuedHandoverPlace,
  HANDOVER_BUDGET_LIMIT,
  HANDOVER_DEPTH_LIMIT,
  type HandoverSender
} from './fork-handover-limits'

const CHAT = [
  '0b1e1c6a-0000-4000-8000-000000000001',
  '0b1e1c6a-0000-4000-8000-000000000002',
  '0b1e1c6a-0000-4000-8000-000000000003',
  '0b1e1c6a-0000-4000-8000-000000000004',
  '0b1e1c6a-0000-4000-8000-000000000005',
  '0b1e1c6a-0000-4000-8000-000000000006'
]

const databases: OrchestrationDb[] = []
afterEach(() => {
  for (const database of databases.splice(0)) {
    database.close()
  }
})

function turn(
  rootItemId: string | null,
  requestIds: string[],
  request: string | null
): BotActingTurn {
  return {
    rootItemId,
    askers: [{ kind: 'owner' }],
    askedBy: [{ kind: 'owner' }],
    request,
    actingOnRequestId: requestIds[0] ?? null,
    requestIds,
    wokenAt: null
  }
}

/** The chain a send from this chat and turn belongs to, refused past its limits, as a send reads it. */
function place(db: OrchestrationDb, sender: HandoverSender & { turn: BotActingTurn }) {
  const read = botRequestChain(db, sender)
  const continued = continuedHandoverPlace(db, sender, read)
  assertHandoverWithinLimits(db, continued, 'handoff')
  return continued
}

/** The code a send is refused with; null when it goes. */
function refusal(send: () => unknown): string | null {
  try {
    send()
    return null
  } catch (error) {
    return error instanceof OrchestrationError ? error.code : String(error)
  }
}

/** Stores a handoff from one chat to another in that chain, as Orca admits it. */
function admit(
  db: OrchestrationDb,
  from: string,
  to: string,
  chain: { depth: number; rootKey: string | null },
  subject: string
): string {
  const admitted = db.admitBotRequest({
    rootKey: chain.rootKey ?? subject,
    fromBotId: 'sender',
    toBotId: 'receiver',
    purpose: 'handoff',
    depth: chain.depth,
    record: '{}',
    message: {
      from: `orca_session_id:${from}`,
      to: `orca_session_id:${to}`,
      subject,
      type: 'handoff'
    }
  })
  if (admitted.kind !== 'sent') {
    throw new Error(`not admitted: ${admitted.kind}`)
  }
  return admitted.message.id
}

describe('handover limits', () => {
  it('gives a verified root forty-eight slots without weakening ordinary, depth, or cycle limits', () => {
    const db = new OrchestrationDb(':memory:')
    databases.push(db)
    const root = { depth: 1, rootKey: 'verified-owner:root' }
    const verified = { verified: true, targetBotId: 'receiver' }
    for (let sent = 0; sent < 48; sent += 1) {
      expect(refusal(() => assertHandoverWithinLimits(db, root, 'handoff', verified))).toBeNull()
      admit(db, CHAT[0]!, CHAT[1]!, root, `part ${sent}`)
      if (sent === 12) {
        expect(
          refusal(() => assertHandoverWithinLimits(db, { ...root, depth: 2 }, 'question'))
        ).toBeNull()
        expect(
          refusal(() =>
            assertHandoverWithinLimits(db, root, 'handoff', {
              verified: true,
              targetBotId: 'sender'
            })
          )
        ).toBe('handover_loop')
      }
    }
    expect(refusal(() => assertHandoverWithinLimits(db, root, 'handoff', verified))).toBe(
      HANDOVER_BUDGET_LIMIT
    )
    expect(refusal(() => assertHandoverWithinLimits(db, { ...root, depth: 2 }, 'question'))).toBe(
      HANDOVER_BUDGET_LIMIT
    )
    expect(
      refusal(() => assertHandoverWithinLimits(db, { ...root, depth: 5 }, 'handoff', verified))
    ).toBe(HANDOVER_DEPTH_LIMIT)
  })
  it('stops a chain past four hops', () => {
    const db = new OrchestrationDb(':memory:')
    databases.push(db)
    let requestIds: string[] = []
    for (let hop = 0; hop < 4; hop += 1) {
      const sender = { sessionId: CHAT[hop]!, turn: turn(`item-${hop}`, requestIds, 'Do it.') }
      const chain = place(db, sender)
      expect(chain.depth).toBe(hop + 1)
      requestIds = [admit(db, CHAT[hop]!, CHAT[hop + 1]!, chain, `hop ${hop}`)]
    }
    const fifth = { sessionId: CHAT[4]!, turn: turn('item-4', requestIds, null) }
    expect(refusal(() => place(db, fifth))).toBe(HANDOVER_DEPTH_LIMIT)
  })

  it('stops one request after twelve handovers, through a usage-limit continue and a worker', () => {
    const db = new OrchestrationDb(':memory:')
    databases.push(db)
    const owner = { sessionId: CHAT[0]!, turn: turn('item-1', [], 'Ship the release.') }
    for (let sent = 0; sent < 12; sent += 1) {
      admit(db, CHAT[0]!, CHAT[1 + (sent % 5)]!, place(db, owner), `part ${sent}`)
    }
    expect(refusal(() => place(db, owner))).toBe(HANDOVER_BUDGET_LIMIT)
    // Orca's own continue after a usage limit opens a new turn naming no request.
    const continued = {
      sessionId: CHAT[0]!,
      turn: turn('item-2', [], NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE)
    }
    expect(refusal(() => place(db, continued))).toBe(HANDOVER_BUDGET_LIMIT)
    const worker = { sessionId: CHAT[0]!, turn: turn(null, [], null), worker: 'dispatch-1' }
    expect(refusal(() => place(db, worker))).toBe(HANDOVER_BUDGET_LIMIT)
    // The owner's next message is a new original request with its own budget.
    const next = { sessionId: CHAT[0]!, turn: turn('item-3', [], 'Now the docs.') }
    expect(place(db, next).depth).toBe(1)
  })
})
