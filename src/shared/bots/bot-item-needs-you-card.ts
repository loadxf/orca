// The Needs you card a chat and the Items list draw for an item waiting on its owner: which chat note
// carries it, and the quick replies a question the agent gave no options gets, so every card answers
// in one click. The answer itself goes through the item's comment path, like any quick reply.
import type { BotItemQuestionShape, BotItemQuickReply } from './bot-item-ask'
import type { BotItemNoteView } from './bot-item-note'
import { parseBotItemEventId, type BotItemEvent } from './bot-items'

const NOTE_ID = /^([wm])(\d+)$/

/** The items a chat note moved to Needs you; none for a run of the owner's quick changes. */
export function botItemNoteNeedsYouUids(note: Pick<BotItemNoteView, 'entries'>): string[] {
  const uids = note.entries.flatMap((entry) =>
    entry.event === 'status' && entry.to === 'needs_you' ? [entry.uid] : []
  )
  return [...new Set(uids)]
}

/** Whether `noteId` is a host note that can carry a card (fixtures and tips use other ids). */
export function botItemNoteCanAsk(noteId: string): boolean {
  return NOTE_ID.test(noteId)
}

/** Whether a chat note shows the item's newest move to Needs you, so only that note carries the live
 *  card and an older ask's note never offers a stale one. A bot's write is noted as `w<id>`, its last
 *  event (the move); a mailed change as `m<id>`, its first event, which shares the move's write time. */
export function botItemNoteHoldsLatestAsk(
  noteId: string,
  events: readonly BotItemEvent[]
): boolean {
  const match = NOTE_ID.exec(noteId)
  const move = events.findLast((event) => event.kind === 'status' && event.data.to === 'needs_you')
  const moveId = move ? parseBotItemEventId(move.id) : null
  if (!match || !move || moveId === null) {
    return false
  }
  const noted = Number(match[2])
  if (match[1] === 'w') {
    return moveId === noted
  }
  const first = events.find((event) => parseBotItemEventId(event.id) === noted)
  return first !== undefined && moveId >= noted && first.at === move.at
}

/** The shape with `fallback` as the quick replies of each one-pick question the agent gave none. */
export function botItemShapeWithFallbackReplies(
  shape: BotItemQuestionShape,
  fallback: readonly BotItemQuickReply[]
): BotItemQuestionShape {
  if (!shape.decisions.some((decision) => decision.replies.length === 0 && !decision.multi)) {
    return shape
  }
  return {
    ...shape,
    decisions: shape.decisions.map((decision) =>
      decision.replies.length === 0 && !decision.multi
        ? { ...decision, replies: [...fallback] }
        : decision
    )
  }
}
