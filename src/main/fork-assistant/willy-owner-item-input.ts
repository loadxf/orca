import { BoundedMap } from '../../shared/collections/bounded-map'
import { parseOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import type { BotItemMail } from '../bots/bot-items-schema'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { MessageRow } from '../runtime/orchestration/db/orchestration-records'
import { WILLY_BOT_ID } from './willy-owner-identity'

const MAX_PENDING = 512
const COMMENT_LIFETIME_MS = 15 * 60_000
type ItemOrigin = { requestId: string; expiresAt: number }
type ItemInput = ItemOrigin & { text: string }
const localComments = new WeakMap<OrcaRuntimeService, BoundedMap<string, ItemOrigin>>()
const deliveredComments = new WeakMap<OrchestrationDb, BoundedMap<string, ItemInput>>()

export function noteLocalWillyComment(
  runtime: OrcaRuntimeService,
  uid: string,
  event: number
): void {
  let comments = localComments.get(runtime)
  if (!comments) {
    comments = new BoundedMap({ maxEntries: MAX_PENDING })
    localComments.set(runtime, comments)
  }
  const requestId = `item:${uid}:${event}`
  comments.set(requestId, {
    requestId,
    expiresAt: Date.now() + COMMENT_LIFETIME_MS
  })
}

export function noteWillyCommentMail(
  runtime: OrcaRuntimeService,
  db: OrchestrationDb,
  mail: BotItemMail,
  messageId: string
): void {
  if (mail.ownerBotId !== WILLY_BOT_ID) {
    return
  }
  const comments = mail.changes.filter(({ event }) => event.kind === 'commented')
  const comment = comments[0]?.event
  if (
    comments.length !== 1 ||
    !comment ||
    mail.changes.some(({ event }) => event.actor.kind !== 'owner' || event.actor.device) ||
    comment.data.askedInConversation ||
    typeof comment.data.text !== 'string'
  ) {
    return
  }
  const pending = localComments.get(runtime)
  const key = `item:${comment.itemUid}:${comment.id}`
  const proof = pending?.get(key)
  if (!proof || proof.expiresAt <= Date.now()) {
    return
  }
  pending?.delete(key)
  let delivered = deliveredComments.get(db)
  if (!delivered) {
    delivered = new BoundedMap({ maxEntries: MAX_PENDING })
    deliveredComments.set(db, delivered)
  }
  delivered.set(messageId, { ...proof, text: comment.data.text })
}

export function takeWillyCommentMail(
  db: OrchestrationDb,
  message: MessageRow,
  sessionId: string
): ItemInput | undefined {
  if (parseOrcaSessionAddress(message.to_handle) !== sessionId) {
    return undefined
  }
  const delivered = deliveredComments.get(db)
  const proof = delivered?.get(message.id)
  delivered?.delete(message.id)
  return proof && proof.expiresAt > Date.now() ? proof : undefined
}

export function restoreRefusedWillyCommentMail(
  db: OrchestrationDb,
  messageId: string,
  proof: ItemInput
): void {
  if (proof.expiresAt > Date.now()) {
    deliveredComments.get(db)?.set(messageId, proof)
  }
}
