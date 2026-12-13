// The desktop's Needs you card on the phone, where the owner already is (an Items list row, a chat note
// in a bot's chat or a group room): the agent's one question with its options, else its prose question
// or "How should it continue?" with Go ahead and Hold off, answered in one tap. The card reads its item
// live, back to its move to Needs you and its ask. The answer is the item's comment naming what it
// answers (shared/bots/bot-item-needs-you-card), through the same pending comments as the item's page,
// so both show it and the host refuses one that no longer waits. Other…, several questions or several
// picks open the item's page. A chat note's card shows only while the note holds the newest move to
// Needs you; a note found past settles, so old history reads each item once.
import { useContext, useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import {
  botItemLatestNeedsYouMove,
  botItemNeedsYouSend,
  botItemNeedsYouTarget,
  botItemNoteCanAsk,
  botItemNoteHoldsLatestAsk,
  botItemNoteNeedsYou
} from '../../../../src/shared/bots/bot-item-needs-you-card'
import type { BotItemNoteView } from '../../../../src/shared/bots/bot-item-note'
import { parseBotItemEventId } from '../../../../src/shared/bots/bot-items'
import { LIST_LEADING_INSET } from '../../components/list/ListGroup'
import { LIST_ROW_PADDING } from '../../components/list/ListRow'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { FilterChip } from '../../components/nav-bar/FilterChip'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { BotItemAnswerContext, type BotItemAnswerHost } from '../bot-item-open'
import { MobileBotTextButton } from '../MobileBotTextButton'
import {
  phoneBotItemFallbackReplies,
  phoneBotItemTargetQuestion
} from './bot-item-fallback-replies'
import { botItemAskCardKey } from './bot-item-ask-card-drafts'
import { botItemCommentDraftKey } from './bot-item-comment-drafts'
import { usePhoneBotItemPendingComments } from './use-phone-bot-item-pending-comments'
import { usePhoneBotItemView } from './use-phone-bot-item-view'

// Chat notes read once and found past: their move was answered, replaced or closed, and never waits again.
const settledNotes = new Set<string>()

type CardProps = {
  host: Omit<BotItemAnswerHost, 'bot' | 'reads' | 'open'>
  bot: { id: string; name: string }
  uid: string
  /** Re-reads the item when it changes: the list's or the chat's read of the bot's items. */
  reads: number
  /** The chat note the card hangs under and the move that note shows; absent under a list row. */
  note?: { id: string; moveId?: string }
  /** Opens the item's page; absent where nothing can, so the card offers no Other…. */
  onOpen?: () => void
}

/** A chat note's cards: one per item it moved to Needs you, of the bot the note names, else the chat's. */
export function MobileBotItemNoteNeedsYouCards({
  note
}: {
  note: Pick<BotItemNoteView, 'noteId' | 'entries' | 'owner'>
}): React.JSX.Element[] | null {
  const host = useContext(BotItemAnswerContext)
  const bot = note.owner ? { id: note.owner.botId, name: note.owner.name } : host?.bot
  if (!host || !bot || !botItemNoteCanAsk(note.noteId)) {
    return null
  }
  const { open } = host
  return botItemNoteNeedsYou(note).map(({ uid, moveId }) => (
    <MobileBotItemNeedsYouCard
      key={uid}
      host={host}
      bot={bot}
      uid={uid}
      reads={host.reads(bot.id)}
      note={{ id: note.noteId, moveId }}
      onOpen={open && (() => open(bot.id, uid))}
    />
  ))
}

export function MobileBotItemNeedsYouCard(props: CardProps): React.JSX.Element | null {
  const key = `${props.host.hostKey}\0${props.bot.id}\0${props.uid}\0${props.note?.id}`
  const [settled, setSettled] = useState(() => settledNotes.has(key))
  return settled ? null : (
    <LiveCard
      {...props}
      settle={() => {
        settledNotes.add(key)
        setSettled(true)
      }}
    />
  )
}

function LiveCard({
  host,
  bot,
  uid,
  reads,
  note,
  onOpen,
  settle
}: CardProps & { settle: () => void }): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const view = usePhoneBotItemView({ client: host.client, uid, reads })
  const { item, events, hasEarlier, loadEarlier } = view
  const pending = usePhoneBotItemPendingComments({
    client: host.client,
    key: botItemAskCardKey(host.hostKey, bot.id, uid),
    uid,
    events,
    hostName: host.hostName,
    showToast: host.showToast,
    draftKey: botItemCommentDraftKey(host.hostId, uid),
    refresh: view.retry
  })
  const move = botItemLatestNeedsYouMove(events)
  // Busy items bury the move under newer Activity: read back to it (the view reads back to the ask).
  const readBack = item?.status === 'needs_you' && !move && hasEarlier
  const earliest = events[0]?.id
  useEffect(() => {
    if (readBack) {
      loadEarlier()
    }
  }, [readBack, earliest, loadEarlier])
  const holds = !note || botItemNoteHoldsLatestAsk(note.id, events, note.moveId)
  // A read from after the note's move that shows it past: answered, replaced, closed or gone. The
  // move is at least the note's own event, or the one its entry names.
  const past =
    note !== undefined &&
    (view.notFound ||
      (item !== null &&
        (parseBotItemEventId(item.lastEventId) ?? 0) >=
          ((note.moveId && parseBotItemEventId(note.moveId)) || Number(note.id.slice(1))) &&
        (item.status !== 'needs_you' || (!holds && (move !== null || !hasEarlier)))))
  useEffect(() => {
    if (past) {
      settle()
    }
  }, [past, settle])
  const target = item && holds ? botItemNeedsYouTarget(item, events) : null
  if (!item || !target) {
    return null
  }
  const answerKey =
    target.kind === 'ask'
      ? target.askId
      : target.kind === 'prose'
        ? target.questionId
        : target.moveId
  const mine = pending.shown.filter((entry) => entry.origin === answerKey)
  const failed = mine.find((entry) => entry.failed)
  const sending = mine.find((entry) => !entry.failed)
  const disabled = !host.online || view.failed
  const answer = (words: string): void => {
    // A second tap, here or on the item's page, while the first is on its way.
    if (pending.current().some((entry) => !entry.failed && entry.origin === answerKey)) {
      return
    }
    const { questionId, plain, intent } = botItemNeedsYouSend(target, words)
    pending.send(
      words,
      [],
      events.at(-1)?.id ?? item.lastEventId,
      questionId,
      plain,
      [],
      [],
      intent
    )
  }
  const replies =
    target.kind === 'ask' && target.decision.replies.length > 0
      ? target.decision.replies
      : phoneBotItemFallbackReplies(t)
  return (
    <View style={note ? styles.chat : styles.list}>
      {/* The whole prose question, which may put its context first: cut short, never to its first line. */}
      <Text style={styles.question} numberOfLines={4}>
        {phoneBotItemTargetQuestion(target, t, item.owner.name ?? bot.name)}
      </Text>
      {failed ? (
        <View style={styles.row} accessibilityLiveRegion="polite">
          <Text style={styles.status}>{t('bots.items.activity.notSent', 'Not sent.')}</Text>
          {failed.mayHaveArrived ? null : (
            <MobileBotTextButton
              label={t('bots.items.activity.retry', 'Retry')}
              accent
              onPress={() => pending.retry(failed.event.id)}
            />
          )}
          <MobileBotTextButton
            label={t('bots.items.activity.discard', 'Discard')}
            onPress={() => pending.discard(failed.event.id)}
          />
        </View>
      ) : sending ? (
        <Text style={styles.status} accessibilityLiveRegion="polite" numberOfLines={2}>
          {t('fork.bots.needsYou.sending', 'Sending: {{answer}}', {
            answer: typeof sending.event.data.text === 'string' ? sending.event.data.text : ''
          })}
        </Text>
      ) : (
        <View style={styles.row}>
          {replies.map((reply) => (
            <FilterChip
              key={reply.label}
              label={reply.label}
              accessibilityLabel={t('bots.needs.actionFor', '{{action}}: {{title}}', {
                action: reply.detail ? `${reply.label}, ${reply.detail}` : reply.label,
                title: item.title
              })}
              disabled={disabled}
              onPress={() => answer(reply.label)}
            />
          ))}
          {onOpen ? (
            <MobileBotTextButton
              label={t('chat.ask.other', 'Other…')}
              disabled={disabled}
              onPress={onOpen}
            />
          ) : null}
        </View>
      )}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  // Under a list row, on the row's text inset; under a chat note, just below it.
  list: {
    gap: spacing.sm,
    paddingLeft: LIST_LEADING_INSET,
    paddingRight: LIST_ROW_PADDING,
    paddingBottom: spacing.md
  },
  chat: { gap: spacing.sm, paddingTop: spacing.xs },
  question: { ...type.rowSubtitle, color: colors.textPrimary },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },

  status: { ...type.rowSubtitle, color: colors.textSecondary }
}))
