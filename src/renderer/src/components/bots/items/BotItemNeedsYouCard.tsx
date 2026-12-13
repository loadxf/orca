// An item's Needs you question where the owner already is (its chat, the Items list), answered in one
// click: the agent's question lines with their quick replies (BotItemQuestionLines, several held until
// Send), else its prose question or a plain "How should it continue?" with Go ahead and Hold off.
// Other… sends the owner's own words; Shift+Enter there opens the item's comment box instead.
// Every answer is the item's comment naming what it answers (the ask, the prose question, or with
// neither the move to Needs you), through the same pending store as the item's own view: both show it
// at once, and the host refuses one that no longer waits, so a second device's answer never lands too.
// The card reads the item live, back to its waiting ask, and shows only while it needs you; a chat
// note's card only while its note holds the newest move to Needs you. A chat note whose move is past
// stays settled, so old history reads it once.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import { cn } from '@/lib/class-names'
import { useLatestHandler } from '@/lib/use-latest-handler'
import type { Bot } from '../../../../../shared/bot-types'
import {
  formatBotItemNumber,
  parseBotItemEventId,
  type BotItem
} from '../../../../../shared/bots/bot-items'
import {
  botItemQuestionLine,
  type BotItemQuestionShape
} from '../../../../../shared/bots/bot-item-ask'
import {
  botItemHostWaitingAsk,
  botItemWaitingAsk
} from '../../../../../shared/bots/bot-item-question-answers'
import {
  botItemLatestNeedsYouMove,
  botItemNoteHoldsLatestAsk
} from '../../../../../shared/bots/bot-item-needs-you-card'
import type { BotItemPendingIntent } from '../../../../../shared/bots/bot-item-pending-comments'
import type { BotItemQuestionStepsSend } from '../../../../../shared/bots/use-bot-item-question-steps'
import { NativeChatCardFrame } from '../../native-chat/NativeChatCardFrame'
import { BotItemMarkdown } from './BotItemMarkdown'
import { BotItemQuestionLines } from './BotItemQuestionLines'
import { requestBotItemAnswer } from './bot-item-open'
import {
  BOT_ITEM_OPEN_QUESTION_BLOCK,
  BOT_ITEM_OPEN_QUESTION_TEXT,
  BotItemQuickReplyRows
} from './BotItemQuickReplyRows'
import { useBotItemFallbackReplies } from './bot-item-fallback-replies'
import { botItemHeldAnswersScope } from './bot-item-held-answers'
import { useBotItemPendingComments } from './use-bot-item-pending-comments'
import {
  useBotItemQuestionSteps,
  type BotItemQuickReplyActions
} from './use-bot-item-question-steps'
import { botItemLastRead } from './use-bot-items'
import { useBotItemView, type BotItemViewRead } from './use-bot-item-view'

type Place = 'chat' | 'list' | 'view'

/** Opens the item where the card is; with `words`, its comment box answering, the words after its own. */
export type BotItemNeedsYouOpen = (words?: string) => void

const NO_ASK: BotItemQuestionShape = { body: '', decisions: [] }

// Chat notes read once and found past: their move was answered, replaced or closed, and never waits again.
const settledNotes = new Set<string>()

/** The card for one item, read live by uid. `noteId`, `moveId`: in a chat, the note it hangs under
 *  and the move to Needs you that note shows, when it names it. */
export function BotItemNeedsYouCard({
  noteId,
  ...props
}: CardProps & { noteId?: string }): React.JSX.Element | null {
  const key = `${botRefKey(props.bot)}\0${props.uid}\0${noteId}`
  const [settled, setSettled] = useState(
    () => noteId !== undefined && (settledNotes.has(key) || isNotePast(props, noteId))
  )
  if (settled) {
    return null
  }
  const note =
    noteId === undefined
      ? undefined
      : {
          id: noteId,
          settle: () => {
            settledNotes.add(key)
            setSettled(true)
          }
        }
  return <LiveCard {...props} note={note} />
}

type CardProps = {
  bot: Bot
  uid: string
  listed?: BotItem
  moveId?: string
  place: Exclude<Place, 'view'>
  /** Opens the item where the card is: its own panel, or its bot's. */
  open: () => void
}

/** The event number a note's move is at least: what a read must reach to tell whether it still waits. */
function notedAt(noteId: string, moveId: string | undefined): number {
  return (moveId ? parseBotItemEventId(moveId) : null) ?? Number(noteId.slice(1))
}

/** The Items tab's last read already shows the note's move past, so history reads nothing. */
function isNotePast({ bot, uid, moveId }: CardProps, noteId: string): boolean {
  const listed = botItemLastRead(bot, uid)
  return (
    listed !== null &&
    listed.status !== 'needs_you' &&
    (parseBotItemEventId(listed.lastEventId) ?? 0) >= notedAt(noteId, moveId)
  )
}

function LiveCard({
  bot,
  uid,
  listed,
  moveId,
  place,
  open,
  note
}: CardProps & { note?: { id: string; settle: () => void } }): React.JSX.Element | null {
  const view = useBotItemView(bot, uid, listed)
  const { item, events, eventsRead, hasEarlier, loadEarlier, deleted } = view
  const move = botItemLatestNeedsYouMove(events)
  const waitingAsk = item ? botItemHostWaitingAsk(item) : null
  // Busy items bury the move and its ask under newer Activity: read back to them, as the item's view does.
  const readBack =
    eventsRead &&
    item?.status === 'needs_you' &&
    (!move || (waitingAsk !== null && !events.some((event) => event.id === waitingAsk)))
  const earliest = events[0]?.id
  useEffect(() => {
    if (readBack && hasEarlier) {
      loadEarlier()
    }
  }, [readBack, hasEarlier, earliest, loadEarlier])
  const holds = note ? botItemNoteHoldsLatestAsk(note.id, events, moveId) : true
  // A read from after the note's move that shows it past: answered, replaced, closed or gone.
  const past =
    note !== undefined &&
    (deleted ||
      (eventsRead &&
        item !== null &&
        (parseBotItemEventId(item.lastEventId) ?? 0) >= notedAt(note.id, moveId) &&
        (item.status !== 'needs_you' || (!holds && (move !== null || !hasEarlier)))))
  const settle = note?.settle
  useEffect(() => {
    if (past) {
      settle?.()
    }
  }, [past, settle])
  // Until its Activity is read, which question waits (and whether one was answered) is unknown.
  if (!item || item.status !== 'needs_you' || !eventsRead || deleted || !holds) {
    return null
  }
  return (
    <BotItemNeedsYouAnswers
      bot={bot}
      item={item}
      view={view}
      place={place}
      openItem={(words) => {
        if (words !== undefined) {
          requestBotItemAnswer(bot, uid, words)
        }
        open()
      }}
    />
  )
}

/** Lines a pending answer gives, by index; none when it answers the question whole. */
function answeredLines(intent: BotItemPendingIntent | undefined): number[] {
  return intent?.answers.flatMap((answer, index) => (answer ? [index] : [])) ?? []
}

/** The card's question and answers, from a read the caller owns. In the item's own view (`view`) it
 *  draws only for a question without lines, which the Activity's comment card can't answer. */
export function BotItemNeedsYouAnswers({
  bot,
  item,
  view,
  place,
  openItem
}: {
  bot: Bot
  item: BotItem
  view: BotItemViewRead
  place: Place
  openItem: BotItemNeedsYouOpen
}): React.JSX.Element | null {
  const t = useTranslate()
  const fallback = useBotItemFallbackReplies()
  const pending = useBotItemPendingComments(bot, item.uid, view.events)
  // One answer per question at a time, wherever it was clicked: a send of the same lines already on
  // its way (read now, so a double click sees the first) drops the second.
  const send: BotItemQuestionStepsSend = (
    text,
    paths = [],
    questionId,
    plain,
    skills,
    skipped,
    intent
  ) => {
    const lines = answeredLines(intent)
    const twice = pending.current().some((entry) => {
      const theirs = answeredLines(entry.intent)
      return (
        !entry.failed &&
        questionId !== undefined &&
        entry.origin === questionId &&
        (lines.length === 0 || theirs.length === 0 || lines.some((line) => theirs.includes(line)))
      )
    })
    if (!twice) {
      const after = view.events.at(-1)?.id ?? item.lastEventId
      pending.send(text, paths, after, questionId, plain, skills, skipped, intent)
    }
  }
  const sendLatest = useLatestHandler(send)
  const { steps, sent, quick } = useBotItemQuestionSteps(
    bot,
    item,
    view.events,
    sendLatest,
    pending.shown,
    view.eventsRead
  )
  const asked = botItemWaitingAsk(item, view.events)
  const move = botItemLatestNeedsYouMove(view.events)
  // What an answer names: the ask, else the prose question, else the move to Needs you.
  const answerKey = asked?.askId ?? item.question?.eventId ?? move?.id
  const mine = pending.shown.filter(
    (entry) =>
      answerKey === undefined || entry.origin === answerKey || entry.intent?.askId === answerKey
  )
  const failed = mine.find((entry) => entry.failed)
  const sending = mine.find((entry) => !entry.failed)
  // The agent's ask is on an earlier page still being read: its own options come with it, never
  // Go ahead and Hold off in their place.
  const askUnread =
    !asked &&
    Boolean(item.question?.decisions?.length) &&
    !view.events.some((event) => event.id === item.question?.eventId)
  if (item.status !== 'needs_you' || (place === 'view' && asked) || askUnread) {
    return null
  }
  const answerInBox = (words = ''): void => openItem(words)
  const actions: BotItemQuickReplyActions = {
    send: quick,
    edit: answerInBox,
    type: answerInBox,
    // Held answers with files go back to the item's own box.
    restore: () => {
      openItem()
      return false
    },
    steps,
    sent
  }
  // Never plain for a question: the answer hands the item back to the bot. A Needs you that asks
  // none is answered by its move, a comment of its own, so a question asked meanwhile stays open.
  const answerProse = (words: string): void => {
    const questionId = item.question?.eventId
    if (questionId) {
      send(words, [], questionId, false, undefined, undefined, {
        askId: questionId,
        shape: NO_ASK,
        answers: []
      })
    } else {
      send(words, [], move?.id, true)
    }
  }
  const prose = item.question ? item.question.text.trim() : ''
  const prompt =
    prose ||
    t('fork.bots.needsYou.continueQuestion', 'How should {{name}} continue?', {
      name: item.owner.name ?? bot.name
    })
  const body = failed ? (
    <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>{t('bots.items.activity.notSent', 'Not sent.')}</span>
      {failed.mayHaveArrived ? null : (
        <button
          type="button"
          className="font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          onClick={() => pending.retry(failed.event.id)}
        >
          {t('bots.items.activity.retry', 'Retry')}
        </button>
      )}
      <button
        type="button"
        className="hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        onClick={() => pending.discard(failed.event.id)}
      >
        {t('bots.items.activity.discard', 'Discard')}
      </button>
    </div>
  ) : asked ? (
    <BotItemQuestionLines
      shape={asked.shape}
      askId={asked.askId}
      heldScope={
        asked.shape.decisions.length > 1
          ? botItemHeldAnswersScope(bot, item.uid, asked.askId)
          : undefined
      }
      waiting
      answers={asked.answers}
      byOrder={asked.byOrder}
      actions={actions}
      className=""
    />
  ) : sending ? (
    <p role="status" className="text-[13px] leading-[19px] text-muted-foreground">
      {t('bots.items.ask.sending', 'Sending…')}{' '}
      <span className="text-foreground/72 [overflow-wrap:anywhere]">
        {typeof sending.event.data.text === 'string' ? sending.event.data.text : ''}
      </span>
    </p>
  ) : (
    <div className={BOT_ITEM_OPEN_QUESTION_BLOCK}>
      <div className={BOT_ITEM_OPEN_QUESTION_TEXT}>
        {/* The whole prose question, which may put its context first: cut short, never to its first line. */}
        <BotItemMarkdown text={prompt} className="line-clamp-4" />
      </div>
      <BotItemQuickReplyRows
        key={answerKey ?? 'item'}
        question={botItemQuestionLine(prompt)}
        quickReplies={fallback}
        onPick={(reply, edit) => (edit ? answerInBox(reply.label) : answerProse(reply.label))}
        onOther={answerProse}
        onAnswerInBox={answerInBox}
      />
    </div>
  )
  const context = asked?.shape.body.trim()
  const label = t('fork.bots.needsYou.label', 'Needs you: {{title}}', { title: item.title })
  if (place === 'chat') {
    return (
      <div className="mt-1.5">
        <NativeChatCardFrame
          heading={t('fork.bots.needsYou.heading', '{{name}} needs your answer', {
            name: item.owner.name ?? bot.name
          })}
          title={`${formatBotItemNumber(item.number)} ${item.title}`}
          label={label}
        >
          {context ? (
            <BotItemMarkdown
              text={context}
              className="mt-1 mb-2 line-clamp-3 text-muted-foreground [&_*]:text-muted-foreground"
            />
          ) : null}
          {/* The chat's ring at full strength, as its card actions use, to clear 3:1 on the card. */}
          <div
            className={cn(
              '[&_button:focus-visible]:ring-2 [&_button:focus-visible]:ring-ring',
              !context && 'mt-1.5'
            )}
          >
            {body}
          </div>
        </NativeChatCardFrame>
      </div>
    )
  }
  return (
    <div role="group" aria-label={label} className={place === 'list' ? 'pb-1.5 pl-8 pr-2' : 'mt-3'}>
      {body}
    </div>
  )
}
