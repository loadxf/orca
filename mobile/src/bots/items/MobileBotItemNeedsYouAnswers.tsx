// The desktop's Needs you card on the phone, where the owner already is (the Items list, a chat note):
// the agent's one question with its options, else its prose question or "How should it continue?" with
// Go ahead and Hold off, answered in one tap. The answer is the item's comment naming what it answers
// (shared/bots/bot-item-needs-you-card), through the same pending comments as the item's page, so
// both show it and the host refuses one that no longer waits. Other…, several questions or several
// picks open the item's page, whose answer card takes them.
import { Pressable, Text, View } from 'react-native'
import {
  botItemNeedsYouSend,
  botItemNeedsYouTarget
} from '../../../../src/shared/bots/bot-item-needs-you-card'
import type { BotItem, BotItemEvent } from '../../../../src/shared/bots/bot-items'
import { LIST_LEADING_INSET } from '../../components/list/ListGroup'
import { LIST_ROW_PADDING } from '../../components/list/ListRow'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { feedback, pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { MobileBotTextButton } from '../MobileBotTextButton'
import { usePhoneBotItemFallbackReplies } from './bot-item-fallback-replies'
import { botItemCommentDraftKey } from './bot-item-comment-drafts'
import { usePhoneBotItemPendingComments } from './use-phone-bot-item-pending-comments'

const NO_EVENTS: readonly BotItemEvent[] = []

export function MobileBotItemNeedsYouAnswers({
  client,
  itemKey,
  hostId,
  hostName,
  botName,
  item,
  events = NO_EVENTS,
  disabled,
  showToast,
  refresh,
  onOpen
}: {
  client: RpcClient | null
  /** The item on its host, as its page keys its pending comments. */
  itemKey: string
  hostId: string
  hostName: string
  botName: string
  item: BotItem
  /** Its Activity as read, which names a bare move to Needs you; a list reads none. */
  events?: readonly BotItemEvent[]
  disabled: boolean
  showToast: (message: string) => void
  refresh: () => void
  onOpen: () => void
}): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const fallback = usePhoneBotItemFallbackReplies()
  const pending = usePhoneBotItemPendingComments({
    client,
    key: itemKey,
    uid: item.uid,
    events,
    hostName,
    showToast,
    draftKey: botItemCommentDraftKey(hostId, item.uid),
    refresh
  })
  const target = botItemNeedsYouTarget(item, events)
  if (!target) {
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
  const answer = (words: string): void => {
    // A second tap, here or on the item's page, while the first is on its way.
    if (pending.current().some((entry) => !entry.failed && entry.origin === answerKey)) {
      return
    }
    const { questionId, plain, intent } = botItemNeedsYouSend(target, words)
    const after = events.at(-1)?.id ?? item.lastEventId
    pending.send(words, [], after, questionId, plain, [], [], intent)
  }
  const question =
    target.kind === 'ask'
      ? target.decision.question
      : target.kind === 'prose'
        ? target.text
        : t('fork.bots.needsYou.continueQuestion', 'How should {{name}} continue?', {
            name: item.owner.name ?? botName
          })
  const replies =
    target.kind === 'ask' && target.decision.replies.length > 0 ? target.decision.replies : fallback
  return (
    <View style={styles.card}>
      {/* The whole prose question, which may put its context first: cut short, never to its first line. */}
      <Text style={styles.question} numberOfLines={4}>
        {question}
      </Text>
      {failed ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <Text style={styles.statusText}>{t('bots.items.activity.notSent', 'Not sent.')}</Text>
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
        <Text style={styles.statusText} accessibilityLiveRegion="polite" numberOfLines={2}>
          {t('fork.bots.needsYou.sending', 'Sending: {{answer}}', {
            answer: typeof sending.event.data.text === 'string' ? sending.event.data.text : ''
          })}
        </Text>
      ) : (
        <View style={styles.replies}>
          {replies.map((reply) => (
            <Pressable
              key={reply.label}
              accessibilityRole="button"
              accessibilityLabel={t('bots.needs.actionFor', '{{action}}: {{title}}', {
                action: reply.label,
                title: item.title
              })}
              accessibilityHint={reply.detail}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => answer(reply.label)}
              style={({ pressed }) => [
                styles.reply,
                pressed && pressedStyle,
                disabled && styles.disabled
              ]}
            >
              <Text style={styles.replyText} numberOfLines={1}>
                {reply.label}
              </Text>
            </Pressable>
          ))}
          <MobileBotTextButton
            label={t('chat.ask.other', 'Other…')}
            disabled={disabled}
            onPress={onOpen}
          />
        </View>
      )}
    </View>
  )
}

/** A Needs you row of the Items list with its card under it, on the row's text inset. */
export function MobileBotNeedsYouItemRow({
  row,
  children
}: {
  row: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  return (
    <View>
      {row}
      <View style={styles.underRow}>{children}</View>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  underRow: {
    paddingLeft: LIST_LEADING_INSET,
    paddingRight: LIST_ROW_PADDING,
    paddingBottom: spacing.md
  },
  card: { gap: spacing.sm },
  question: { ...type.rowSubtitle, color: colors.textPrimary },
  replies: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  // 44 pt tall to tap, as the chat's answer card rows.
  reply: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgRaised
  },
  replyText: { ...type.rowTitle, color: colors.textPrimary, fontWeight: '500' },
  disabled: { opacity: feedback.disabledOpacity },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  statusText: { ...type.rowSubtitle, color: colors.textSecondary }
}))
