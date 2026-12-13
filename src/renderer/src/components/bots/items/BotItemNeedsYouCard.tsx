// An item's Needs you question where the owner already is (its chat, the Items list), answered in one
// click: the agent's question lines with their quick replies (BotItemQuestionLines, several held until
// Send), else its prose question or a plain "How should it continue?" with Go ahead and Hold off.
// Other… sends the owner's own words; Shift+Enter there opens the item's comment box instead.
// Every answer is the item's comment answering its question, through the same pending store as the
// item's own view, so both show it at once and the host refuses one meant for a replaced question.
// The card reads the item live and shows only while it needs you; a chat note's card only while its
// note holds the newest ask.
import { useRef } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useLatestHandler } from '@/lib/use-latest-handler'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/bot-items'
import {
  botItemQuestionLine,
  type BotItemQuestionShape
} from '../../../../../shared/bots/bot-item-ask'
import { botItemWaitingAsk } from '../../../../../shared/bots/bot-item-question-answers'
import { botItemNoteHoldsLatestAsk } from '../../../../../shared/bots/bot-item-needs-you-card'
import type { BotItemQuestionStepsSend } from '../../../../../shared/bots/use-bot-item-question-steps'
import { NativeChatCardFrame } from '../../native-chat/NativeChatCardFrame'
import { BotItemMarkdown } from './BotItemMarkdown'
import { BotItemQuestionLines } from './BotItemQuestionLines'
import {
  BOT_ITEM_OPEN_QUESTION_BLOCK,
  BOT_ITEM_OPEN_QUESTION_TEXT,
  BotItemQuickReplyRows
} from './BotItemQuickReplyRows'
import { useBotItemFallbackReplies } from './bot-item-fallback-replies'
import { botItemHeldAnswersScope } from './bot-item-held-answers'
import { openBotItem, openBotItemToAnswer } from './bot-item-open'
import { useBotItemPendingComments } from './use-bot-item-pending-comments'
import {
  useBotItemQuestionSteps,
  type BotItemQuickReplyActions
} from './use-bot-item-question-steps'
import { useBotItemView, type BotItemViewRead } from './use-bot-item-view'

type Place = 'chat' | 'list' | 'view'

const NO_ASK: BotItemQuestionShape = { body: '', decisions: [] }

/** The card for one item, read live by uid. `noteId`: in a chat, the note it hangs under. */
export function BotItemNeedsYouCard({
  bot,
  uid,
  listed,
  noteId,
  place
}: {
  bot: Bot
  uid: string
  listed?: BotItem
  noteId?: string
  place: Exclude<Place, 'view'>
}): React.JSX.Element | null {
  const view = useBotItemView(bot, uid, listed)
  const { item } = view
  // Until its Activity is read, which question waits (and whether one was answered) is unknown.
  if (!item || item.status !== 'needs_you' || !view.eventsRead || view.deleted) {
    return null
  }
  if (noteId !== undefined && !botItemNoteHoldsLatestAsk(noteId, view.events)) {
    return null
  }
  return <BotItemNeedsYouAnswers bot={bot} item={item} view={view} place={place} />
}

/** The card's question and answers, from a read the caller owns. In the item's own view (`view`) it
 *  draws only for a question without lines, which the Activity's comment card can't answer. */
export function BotItemNeedsYouAnswers({
  bot,
  item,
  view,
  place
}: {
  bot: Bot
  item: BotItem
  view: BotItemViewRead
  place: Place
}): React.JSX.Element | null {
  const t = useTranslate()
  const fallback = useBotItemFallbackReplies()
  const pending = useBotItemPendingComments(bot, item.uid, view.events)
  // Each ask takes one answer from this card: a second click before the first send shows is dropped.
  const answered = useRef(new Set<string>())
  const send: BotItemQuestionStepsSend = (text, paths = [], questionId, ...rest) => {
    const key = questionId ?? 'item'
    if (answered.current.has(key)) {
      return
    }
    answered.current.add(key)
    pending.send(text, paths, view.events.at(-1)?.id ?? item.lastEventId, questionId, ...rest)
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
  // A prose question is still the one the answer is for, so a reply after a newer one is refused.
  const askKey = asked?.askId ?? item.question?.eventId
  const mine = pending.shown.filter(
    (entry) => askKey === undefined || entry.origin === askKey || entry.intent?.askId === askKey
  )
  const failed = mine.find((entry) => entry.failed)
  const sending = mine.find((entry) => !entry.failed)
  if (item.status !== 'needs_you' || (place === 'view' && asked)) {
    return null
  }
  const answerInBox = (words?: string): void => openBotItemToAnswer(bot, item.uid, words)
  const actions: BotItemQuickReplyActions = {
    send: quick,
    edit: answerInBox,
    type: answerInBox,
    // Held answers with files go back to the item's own box.
    restore: () => {
      openBotItem(bot, item.uid)
      return false
    },
    steps,
    sent
  }
  // Never plain: an answer to a prose question, or to none, hands the item back to the bot.
  const answerProse = (words: string): void => {
    const questionId = item.question?.eventId
    send(
      words,
      [],
      questionId,
      false,
      undefined,
      undefined,
      questionId ? { askId: questionId, shape: NO_ASK, answers: [] } : undefined
    )
  }
  const question = item.question
    ? botItemQuestionLine(item.question.gist || item.question.text)
    : ''
  const prompt =
    question ||
    t('fork.bots.needsYou.continueQuestion', 'How should {{name}} continue?', {
      name: item.owner.name ?? bot.name
    })
  const body = failed ? (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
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
        onClick={() => {
          answered.current.clear()
          pending.discard(failed.event.id)
        }}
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
        <BotItemMarkdown text={prompt} />
      </div>
      <BotItemQuickReplyRows
        key={askKey ?? 'item'}
        question={prompt}
        quickReplies={fallback}
        onPick={(reply, edit) => (edit ? answerInBox(reply.label) : answerProse(reply.label))}
        onOther={answerProse}
        onAnswerInBox={answerInBox}
      />
    </div>
  )
  const context = asked?.shape.body.trim()
  if (place === 'chat') {
    return (
      <div className="mt-1.5">
        <NativeChatCardFrame
          heading={t('fork.bots.needsYou.heading', '{{name}} needs your answer', {
            name: item.owner.name ?? bot.name
          })}
          label={t('fork.bots.needsYou.label', 'Needs you: {{title}}', { title: item.title })}
        >
          {context ? (
            <BotItemMarkdown
              text={context}
              className="mt-1 mb-2 line-clamp-3 text-muted-foreground [&_*]:text-muted-foreground"
            />
          ) : null}
          <div className={cn(!context && 'mt-1.5')}>{body}</div>
        </NativeChatCardFrame>
      </div>
    )
  }
  return (
    <div
      role="group"
      aria-label={t('fork.bots.needsYou.label', 'Needs you: {{title}}', { title: item.title })}
      className={place === 'list' ? 'pb-1.5 pl-8 pr-2' : 'mt-3'}
    >
      {body}
    </div>
  )
}
