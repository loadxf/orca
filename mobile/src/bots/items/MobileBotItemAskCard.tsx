// The item's waiting ask in chat's own answer card, docked where the comment box is: each open question
// with its options (detail, Recommended, pick several where the agent asked so), Other… for your own
// words, one question at a time when there are several. The answers post as one comment naming the ask,
// so the agent wakes once; lines left unanswered close as skipped. Not now folds it to the chat's strip.
// A wait with no options to pick (a prose question, a bare move to Needs you) gets Go ahead / Hold off.
import { useContext, useEffect, useRef, useState } from 'react'
import { Alert, Keyboard, Pressable, Text } from 'react-native'
import { ChevronUp } from 'lucide-react-native'
import {
  botItemQuestionLine,
  type BotItemQuestionShape,
  type BotItemQuickReply
} from '../../../../src/shared/bots/bot-item-ask'
import { botItemAnswersText } from '../../../../src/shared/bots/bot-item-answer-lines'
import {
  botItemNeedsYouSend,
  botItemNeedsYouTarget,
  botItemShapeWithFallbackReplies,
  type BotItemNeedsYouTarget
} from '../../../../src/shared/bots/bot-item-needs-you-card'
import type { BotItemPendingComment } from '../../../../src/shared/bots/bot-item-pending-comments'
import { isBotItemReplyingTo } from '../../../../src/shared/bots/bot-item-replying'
import type { BotItemQuestionStepsSend } from '../../../../src/shared/bots/use-bot-item-question-steps'
import { usePhoneBotItemFallbackReplies } from './bot-item-fallback-replies'
import { botItemWaitingAsk } from '../../../../src/shared/bots/bot-item-question-answers'
import {
  BOT_ITEM_LIMITS,
  type BotItem,
  type BotItemEvent
} from '../../../../src/shared/bots/bot-items'
import type { AskAnswerSelection } from '../../../../src/shared/native-chat/input/questions/native-chat-ask-answer'
import type { AskPrompt } from '../../../../src/shared/native-chat/input/questions/native-chat-ask-types'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { pressedStyle, radii, spacing, typography } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { MobileNativeChatAsk } from '../../session/native-chat/input/prompts/MobileNativeChatAsk'
import type { MobileNativeChatCollapsedPrompt } from '../../session/native-chat/input/prompts/MobileNativeChatPromptStrip'
import {
  setMobileComposerFocused,
  useMobileComposerFocused
} from '../../session/native-chat/composer/drafts/mobile-native-chat-draft-inputs'
import { useMobilePromptTypingDeferral } from '../../session/native-chat/input/prompts/use-mobile-prompt-typing-deferral'
import { BotItemCommentMicContext } from './bot-item-comment-mic'
import {
  readBotItemAskCardDraft,
  retireBotItemAskCardDraft,
  saveBotItemAskCardDraft
} from './bot-item-ask-card-drafts'
import { botItemHeldAnswersLimitNotice } from './bot-item-held-answers-notice'

/** `target`: a prose question or a move to Needs you, which the card answers with the fallback
 *  replies and posts as the desktop's Needs you card does, not as an ask's lines. */
type OpenAsk = {
  askId: string
  shape: BotItemQuestionShape
  open: number[]
  target?: Exclude<BotItemNeedsYouTarget, { kind: 'ask' }>
}

// The answer box opens two lines tall under the question, not chat's three, and grows to the usual seven.
const ANSWER_LINES = { min: 2, max: 7 }

/** The collapsed question as an inset card matching the comment box below it. */
export function MobileBotItemAskStrip({
  prompt
}: {
  prompt: MobileNativeChatCollapsedPrompt | null
}): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stripStylesSheet)
  const t = useMobileTranslation()
  if (!prompt) {
    return null
  }
  return (
    <Pressable
      testID="bot-item-prompt-strip"
      accessibilityRole="button"
      accessibilityLabel={`${t('chat.promptStrip.expand', 'Expand')}: ${prompt.title}`}
      accessibilityState={{ expanded: false }}
      onPress={prompt.expand}
      style={({ pressed }) => [styles.stripCard, pressed && pressedStyle]}
    >
      <Text style={styles.stripTitle} numberOfLines={2} ellipsizeMode="tail">
        {prompt.title}
      </Text>
      <ChevronUp size={16} color={colors.textMuted} />
    </Pressable>
  )
}

const stripStylesSheet = themedStyleSheet((colors) => ({
  stripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.sheetGroup
  },
  stripTitle: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.bodySize,
    lineHeight: 20,
    fontWeight: '600'
  }
}))

/** The waiting ask's lines no comment answered yet; the item's own copy of its question stands in until
 *  its event is read. A line the agent gave no options gets `fallback`; so does a prose question, and
 *  a move to Needs you that asks nothing (`continueQuestion`), so every wait answers in one tap. */
export function botItemOpenAsk(
  item: BotItem,
  events: readonly BotItemEvent[],
  fallback: readonly BotItemQuickReply[],
  continueQuestion: string
): OpenAsk | null {
  const waiting = botItemWaitingAsk(item, events)
  if (waiting && waiting.shape.decisions.length > 0) {
    const open = waiting.answers.flatMap((answer, index) => (answer ? [] : [index]))
    return open.length > 0
      ? {
          askId: waiting.askId,
          shape: botItemShapeWithFallbackReplies(waiting.shape, fallback),
          open
        }
      : null
  }
  const { question } = item
  const decisions = question?.decisions
  if (
    item.status === 'needs_you' &&
    question &&
    decisions?.length &&
    !events.some((event) => event.id === question.eventId)
  ) {
    return {
      askId: question.eventId,
      shape: botItemShapeWithFallbackReplies({ body: '', decisions }, fallback),
      open: decisions.map((_, index) => index)
    }
  }
  const target = botItemNeedsYouTarget(item, events)
  if (!target || target.kind === 'ask') {
    return null
  }
  return {
    askId: target.kind === 'prose' ? target.questionId : target.moveId,
    shape: {
      body: '',
      decisions: [
        {
          question: target.kind === 'prose' ? target.text : continueQuestion,
          replies: [...fallback]
        }
      ]
    },
    open: [0],
    target
  }
}

type AskSend = (text: string, answering: { askId: string; skipped: readonly number[] }) => void

/** The item page's open ask, whether a reply to it is on its way, and how its card posts: an ask's
 *  lines as their quick replies do (`quick`), a prose question or a bare move as the desktop's Needs
 *  you card does (through `send`). */
export function usePhoneBotItemOpenAsk(
  { item, events }: { item: BotItem | null; events: readonly BotItemEvent[] },
  botName: string,
  pending: readonly BotItemPendingComment[],
  quick: AskSend,
  send: BotItemQuestionStepsSend
): { openAsk: OpenAsk | null; replying: boolean; answer: AskSend } {
  const t = useMobileTranslation()
  const fallback = usePhoneBotItemFallbackReplies()
  const openAsk = item
    ? botItemOpenAsk(
        item,
        events,
        fallback,
        t('fork.bots.needsYou.continueQuestion', 'How should {{name}} continue?', {
          name: item.owner.name ?? botName
        })
      )
    : null
  const target = openAsk?.target
  return {
    openAsk,
    // A reply already on its way answers its question, before the host's read says so; a move's
    // answer is plain, so it is known by the move it names.
    replying: pending.some((entry) =>
      target?.kind === 'move'
        ? !entry.failed && entry.origin === target.moveId
        : isBotItemReplyingTo(entry, openAsk?.askId ?? null)
    ),
    answer: (text, answering) => {
      if (!target) {
        quick(text, answering)
        return
      }
      const { questionId, plain, intent } = botItemNeedsYouSend(target, text)
      send(text, [], questionId, plain, undefined, undefined, intent)
    }
  }
}

function askPrompt({ shape, open }: OpenAsk): AskPrompt {
  return {
    questions: open.map((index) => {
      const decision = shape.decisions[index]!
      return {
        question: decision.question,
        multiSelect: decision.multi === true,
        options: decision.replies.map((reply) => ({
          label: reply.label,
          ...(reply.detail ? { description: reply.detail } : {}),
          ...(reply.recommended ? { recommended: true as const } : {})
        }))
      }
    })
  }
}

/** One comment for the card's answers, each line as a quick reply of its ask writes it, and the open
 *  lines it leaves unanswered. */
function answerOf(
  { shape, open }: OpenAsk,
  selections: readonly AskAnswerSelection[]
): { text: string; skipped: number[] } {
  const answers = shape.decisions.map((): string | null => null)
  selections.forEach((selection, at) => {
    const index = open[at]!
    const labels = selection.indices.map((pick) => shape.decisions[index]!.replies[pick]!.label)
    const words = [...labels, selection.other?.trim() ?? ''].filter(Boolean).join(', ')
    answers[index] = words || null
  })
  return {
    // One question takes the words alone, as a quick reply sends them.
    text: shape.decisions.length > 1 ? botItemAnswersText(shape, answers) : (answers[0] ?? ''),
    skipped: open.filter((index) => !answers[index])
  }
}

export function useMobileBotItemAskSlot({
  itemKey,
  ask,
  online,
  replying,
  loaded,
  host,
  onOpenWithCard,
  send,
  commentScope,
  hasDraft = false
}: {
  /** The item on its host, whose card keeps its unsent picks and words when the page closes. */
  itemKey: string
  /** Null while nothing waits. */
  ask: OpenAsk | null
  online: boolean
  /** A reply is on its way: the card stays mounted under the box, so a reply that fails or answers
   *  nothing gives its picks back. */
  replying: boolean
  /** The item is read, so the page has opened. */
  loaded: boolean
  /** The host's read of the item and the events loaded so far, which retire its kept card; null
   *  until read. */
  host: { item: BotItem; events: readonly BotItemEvent[] } | null
  /** The page opened with the card up: it starts at its title, not at the end of Activity. */
  onOpenWithCard: () => void
  send: (text: string, answering: { askId: string; skipped: readonly number[] }) => void
  commentScope?: string | null
  hasDraft?: boolean
}): {
  card: React.JSX.Element | null
  /** The card or its strip stands for the question. */
  askOpen: boolean
  /** The card shows in the comment box's place. */
  askShown: boolean
  /** Not now, offline or dictating: the strip shows in the card's place, which stays mounted. */
  strip: MobileNativeChatCollapsedPrompt | null
  /** Folds the card to its strip, as Not now does. */
  fold: () => void
} {
  const t = useMobileTranslation()
  const [folded, setFolded] = useState<string | null>(null)
  // As chat's card, it waits while dictation runs or lands in the box.
  const mic = useContext(BotItemCommentMicContext)
  const micBusy = mic?.micActive === true || mic?.micProcessing === true
  const commentFocused = useMobileComposerFocused(commentScope)
  const key = ask?.askId ?? null
  const typingDeferral = useMobilePromptTypingDeferral(key, commentFocused || hasDraft || micBusy)
  const askOpen = ask !== null && !replying
  const hidden = folded === key || typingDeferral.deferred
  const askShown = askOpen && !hidden && online && !micBusy
  const opened = useRef(false)
  useEffect(() => {
    if (!opened.current && loaded) {
      opened.current = true
      if (askShown) {
        onOpenWithCard()
      }
    }
  }, [loaded, askShown, onOpenWithCard])
  useEffect(() => {
    // The card takes the comment box's place: a keyboard up for the box would type into it unseen.
    if (askShown) {
      Keyboard.dismiss()
      setMobileComposerFocused(commentScope, false)
    }
  }, [askShown, commentScope])
  const hostItem = host?.item ?? null
  const hostEvents = host?.events ?? null
  useEffect(() => {
    // Each read: a card kept for a replaced, answered or closed ask goes; the open ask's stays
    // across Back, offline, Not now, a failed Send and history still loading.
    if (hostItem && hostEvents) {
      retireBotItemAskCardDraft(itemKey, hostItem, hostEvents)
    }
  }, [itemKey, hostItem, hostEvents])
  const fold = (): void => setFolded(key)
  if (!ask) {
    return { card: null, askOpen, askShown, strip: null, fold }
  }
  const first = ask.shape.decisions[ask.open[0]!]!
  return {
    askOpen,
    askShown,
    fold,
    strip:
      askOpen && !askShown
        ? {
            title: botItemQuestionLine(first.question),
            expand: () => {
              setFolded(null)
              typingDeferral.expand()
            }
          }
        : null,
    // One card per ask: a line answered elsewhere leaves it, and the other lines keep their picks.
    // Offline it folds, so the comment box says why; its picks stay for when the host is back.
    card: (
      <MobileNativeChatAsk
        key={ask.askId}
        prompt={askPrompt(ask)}
        questionKeys={ask.open.map(String)}
        drafts={{
          saved: readBotItemAskCardDraft(itemKey, ask.askId),
          onChange: (questions) => saveBotItemAskCardDraft(itemKey, ask.askId, questions)
        }}
        answerPending={!online}
        onAnswer={async (selections) => {
          const { text, skipped } = answerOf(ask, selections)
          if (!text) {
            return false
          }
          // The host refuses a longer comment, and every Retry with it: the card keeps its picks.
          if (text.length > BOT_ITEM_LIMITS.text) {
            Alert.alert(
              botItemHeldAnswersLimitNotice(t, { kind: 'text', max: BOT_ITEM_LIMITS.text })
            )
            return false
          }
          send(text, { askId: ask.askId, skipped })
          return true
        }}
        onCollapse={fold}
        autoFocus={askShown}
        answerLines={ANSWER_LINES}
      />
    )
  }
}
