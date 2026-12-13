// The Needs you card a chat and the Items list draw for an item waiting on its owner: which chat note
// carries it, and the quick replies a question the agent gave no options gets, so every card answers
// in one click. The answer itself goes through the item's comment path, like any quick reply.
import type { BotItemDecision, BotItemQuestionShape, BotItemQuickReply } from './bot-item-ask'
import type { BotItemNoteEntry, BotItemNoteView } from './bot-item-note'
import type { BotItemPendingIntent } from './bot-item-pending-comments'
import { botItemEventId, parseBotItemEventId, type BotItem, type BotItemEvent } from './bot-items'

const NOTE_ID = /^([wm])(\d+)$/

/** An item a chat note moved to Needs you, with that move's event when the note names it. */
export type BotItemNoteNeedsYou = { uid: string; moveId?: string }

/** The items a chat note moved to Needs you, each by its last such move in the note. */
export function botItemNoteNeedsYou(note: Pick<BotItemNoteView, 'entries'>): BotItemNoteNeedsYou[] {
  const moves = new Map<string, BotItemNoteNeedsYou>()
  for (const entry of note.entries) {
    if (entry.event === 'status' && entry.to === 'needs_you') {
      moves.delete(entry.uid)
      moves.set(entry.uid, { uid: entry.uid, ...(entry.eventId ? { moveId: entry.eventId } : {}) })
    }
  }
  return [...moves.values()]
}

/** Whether `noteId` is a host note that can carry a card (fixtures and tips use other ids). */
export function botItemNoteCanAsk(noteId: string): boolean {
  return NOTE_ID.test(noteId)
}

/** A bot write's entries with its move's event named, as notes from before entries carried it: the
 *  write is noted as `w<id>`, its last event the move. Lets a note folded into another keep its move. */
export function botItemNoteEntriesWithMoveIds(
  noteId: string,
  entries: readonly BotItemNoteEntry[]
): BotItemNoteEntry[] {
  const write = /^w(\d+)$/.exec(noteId)
  return entries.map((entry) =>
    write && entry.event === 'status' && !entry.eventId
      ? { ...entry, eventId: botItemEventId(Number(write[1])) }
      : entry
  )
}

/** The item's newest move to Needs you among `events`. */
export function botItemLatestNeedsYouMove(events: readonly BotItemEvent[]): BotItemEvent | null {
  return (
    events.findLast((event) => event.kind === 'status' && event.data.to === 'needs_you') ?? null
  )
}

/** Whether a chat note shows the item's newest move to Needs you, so only that note carries the live
 *  card and an older ask's note never offers a stale one. `moveId`: the move as the note's entry names
 *  it. Else, from older notes: a bot's write is noted as `w<id>`, its last event (the move); a mailed
 *  change as `m<id>`, its first event, which shares the move's write time. */
export function botItemNoteHoldsLatestAsk(
  noteId: string,
  events: readonly BotItemEvent[],
  moveId?: string
): boolean {
  const match = NOTE_ID.exec(noteId)
  const move = botItemLatestNeedsYouMove(events)
  const latest = move ? parseBotItemEventId(move.id) : null
  if (!match || !move || latest === null) {
    return false
  }
  if (moveId !== undefined) {
    return parseBotItemEventId(moveId) === latest
  }
  const noted = Number(match[2])
  if (match[1] === 'w') {
    return latest === noted
  }
  const first = events.find((event) => parseBotItemEventId(event.id) === noted)
  return first !== undefined && latest >= noted && first.at === move.at
}

/** What a one-tap answer names, as the desktop's card sends it: the agent's one question (`ask`), its
 *  prose question (`prose`, never plain: it hands the item back), or with no question the move to
 *  Needs you (`move`, plain, so a question asked meanwhile stays open). */
export type BotItemNeedsYouTarget =
  | { kind: 'ask'; askId: string; decision: BotItemDecision }
  | { kind: 'prose'; questionId: string; text: string }
  | { kind: 'move'; moveId: string }

/** The answer a card can give in one tap from the item's read: null while it doesn't need you, for an
 *  ask of several questions or several picks (the item's own page answers those), and for a move whose
 *  event `events` doesn't hold. */
export function botItemNeedsYouTarget(
  item: Pick<BotItem, 'status' | 'question' | 'waitingAsk'>,
  events: readonly BotItemEvent[]
): BotItemNeedsYouTarget | null {
  const { question } = item
  if (item.status !== 'needs_you') {
    return null
  }
  if (question) {
    // Another ask waits, still on an earlier page: the item's own question doesn't stand for it.
    if (item.waitingAsk !== undefined && item.waitingAsk !== question.eventId) {
      return null
    }
    const decisions = question.decisions ?? []
    if (decisions.length === 0) {
      return { kind: 'prose', questionId: question.eventId, text: question.text.trim() }
    }
    const [decision] = decisions
    return decisions.length === 1 && !(decision!.multi && decision!.replies.length > 0)
      ? { kind: 'ask', askId: question.eventId, decision: decision! }
      : null
  }
  const move = item.waitingAsk === undefined ? botItemLatestNeedsYouMove(events) : null
  return move ? { kind: 'move', moveId: move.id } : null
}

/** How `words` answering `target` post: the question or move they name, whether they answer none,
 *  and what they answer, kept on the device so a refusal gives the words back. */
export function botItemNeedsYouSend(
  target: BotItemNeedsYouTarget,
  words: string
): { questionId: string; plain: boolean; intent?: BotItemPendingIntent } {
  switch (target.kind) {
    case 'ask':
      return {
        questionId: target.askId,
        plain: false,
        intent: {
          askId: target.askId,
          shape: { body: '', decisions: [target.decision] },
          answers: [words]
        }
      }
    case 'prose':
      return {
        questionId: target.questionId,
        plain: false,
        intent: { askId: target.questionId, shape: { body: '', decisions: [] }, answers: [] }
      }
    case 'move':
      return { questionId: target.moveId, plain: true }
  }
}

/** The shape with `fallback` as the quick replies of each question the agent gave none, picked one
 *  at a time even where it asked for several (there is nothing to pick several of), with Other… too. */
export function botItemShapeWithFallbackReplies(
  shape: BotItemQuestionShape,
  fallback: readonly BotItemQuickReply[]
): BotItemQuestionShape {
  if (!shape.decisions.some((decision) => decision.replies.length === 0)) {
    return shape
  }
  return {
    ...shape,
    decisions: shape.decisions.map((decision) =>
      decision.replies.length === 0
        ? { question: decision.question, replies: [...fallback] }
        : decision
    )
  }
}
