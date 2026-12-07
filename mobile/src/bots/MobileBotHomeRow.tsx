import type React from 'react'
import { longPressAccessibility } from '../components/list/long-press-accessibility'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ChevronDown, ChevronRight } from 'lucide-react-native'
import type { BotSearchRange } from '../../../src/shared/bots/bot-sidebar-search'
import { BotSearchMatches } from './BotSearchMatches'
import type { Worktree, WorktreeRowView } from '../worktree/workspace-list/workspace-list-types'
import { formatTimeAgo } from '../worktree/agent-lineage/agent-row-display'
import {
  mobileBotGroupLine,
  mobileBotRowLimitText,
  mobileBotRowLine,
  mobileBotRowLineText,
  mobileBotRowNeedsYou
} from './mobile-bot-row-line'
import { useMobileBotUsageLimitStop } from './use-mobile-bot-usage-limit-stop'
import { MotionView } from '../components/motion/css-transition'
import { pressFeedbackStyle } from '../components/controls/press-feedback'
import { useReduceMotion } from '../platform/accessibility/use-reduced-motion'
import { triggerMediumImpact } from '../platform/haptics/haptics'
import { spacing, type } from '../theme/mobile-theme'
import { dense, denseRow } from '../theme/mobile-density-scale'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { AgentSpinner } from '../agents/presentation/AgentSpinner'
import { intlLocaleFor } from '../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../i18n/use-mobile-translation'
import { useSharedNow } from '../hooks/use-now'
import { HostContextPill } from '../worktree/row-presentation/HostContextPill'
import { MobileBotFaceStack } from './MobileBotFaceStack'
import { MobileConnectorSourceIcon } from './MobileConnectorSourceIcon'
import {
  MobileBotNeedsYouCount,
  MobileBotRowAvatar,
  MobileBotRowStatus,
  MobileBotUpNextCount
} from './MobileBotRowBadges'
import type { MobileBotGroupRowFacts } from './host-bot-row-facts'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { MobileChatConditionBadge } from '../fork-bots/MobileChatConditionBadge'
import { MobileUnreadCountBubble } from '../fork-bots/MobileUnreadCountBubble'
import { mobileBotRowCondition, unreadAgentThreadCount } from './mobile-bot-row-condition'

/** The bot's home opens through the same workspace control as every other row. */
export function MobileBotHomeRow({
  item,
  view,
  isReadOnly,
  pairedHostId,
  onPress,
  onLongPress,
  onToggle
}: {
  item: Worktree
  view: WorktreeRowView
  isReadOnly: boolean
  /** The paired computer, whose status feed says which of its sessions stopped on a usage limit. */
  pairedHostId: string | null
  onPress: () => void
  onLongPress?: () => void
  onToggle?: () => void
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const intlLocale = intlLocaleFor(useMobileUiLocale())
  const now = useSharedNow(30_000)
  const bot = view.botFacts!
  // The desktop row's line, from its Chat's and threads' agent rows; waits while nothing works. A
  // search that found the bot by what it's for shows that in its place.
  const line = bot.searchPurpose ? null : mobileBotRowLine(bot, item.agents ?? [], now, t)
  // The line's count, so the badge never disagrees with it; a down host's row keeps its last, greyed.
  const needsYou = mobileBotRowNeedsYou(bot.line, item.agents ?? [], now)
  // A down server's bot shows only where it runs and that computer's word: its last activity isn't live.
  const down = bot.host?.word !== undefined
  const asking = !down && line?.kind === 'needYouElsewhere'
  // A server's sessions aren't on its paired computer's feed; a search's purpose line keeps its place.
  const feedHost = down || bot.host || bot.searchPurpose ? null : pairedHostId
  const stop = useMobileBotUsageLimitStop(feedHost, bot.workspaceIds, now)
  const limitText = mobileBotRowLimitText(
    stop,
    line,
    { ...bot.line, dot: bot.dot },
    now,
    t,
    intlLocale
  )
  const lineText =
    limitText ??
    (line ? mobileBotRowLineText(line, now, t) : (bot.searchPurpose?.text ?? bot.statusLine))
  // The line names who waits on an access answer, since nothing else on the row says it.
  const preview = down
    ? ''
    : asking && bot.askedForAccess
      ? `${lineText} · ${t('bots.needs.access', '{{person}} asked for access', { person: bot.askedForAccess })}`
      : lineText
  const age =
    !down && !limitText && line?.kind === 'activity' && line.at !== null
      ? formatTimeAgo(line.at, now, t)
      : null
  // The desktop's mark before a thread's label, which leads an activity line.
  const placeSource =
    !down && !limitText && line?.kind === 'activity' ? (line.place?.source ?? null) : null
  const count = view.lineageChildCount ?? 0
  const Chevron = view.lineageCollapsed ? ChevronRight : ChevronDown
  const agents = item.agents ?? []
  const condition = mobileBotRowCondition({
    dot: down ? null : bot.dot,
    paused: bot.paused,
    needsYou,
    agents,
    workersWorking: down ? 0 : bot.line.workers?.working,
    now
  })
  const unreadChats = down ? 0 : unreadAgentThreadCount(agents)
  return (
    <MobileBotRowView
      avatar={
        <MobileBotRowAvatar
          avatar={bot.avatar}
          dot={down ? null : bot.dot}
          stopped={!down && limitText !== null}
        />
      }
      title={item.displayName}
      assistant={bot.assistant === true}
      unread={item.unread}
      preview={preview}
      previewBold={down ? undefined : bot.searchPurpose?.ranges}
      asking={asking}
      previewLeading={
        <>
          {bot.host ? (
            <HostContextPill
              hostId={bot.host.id}
              label={bot.host.label}
              healthLabel={bot.host.word}
            />
          ) : null}
          {placeSource ? <MobileConnectorSourceIcon source={placeSource} size={12} /> : null}
        </>
      }
      age={age}
      active={item.isActive}
      dimmed={view.dimmed}
      divider={view.botDivider === true}
      fullDivider={view.botAfterAssistant === true}
      disabled={isReadOnly}
      onPress={onPress}
      onLongPress={onLongPress}
      titleTrailing={
        <>
          <MobileUnreadCountBubble count={unreadChats} />
          {/* The line already says "N need you": the count once. */}
          {needsYou > 0 && !(asking && limitText === null) ? (
            <MobileBotNeedsYouCount count={needsYou} />
          ) : null}
          {bot.upNext ? <MobileBotUpNextCount count={bot.upNext} /> : null}
          <MobileChatConditionBadge condition={condition} />
          {/* Its live chats list under it unfolded, so only a folded bot, or one whose chats this host
              can't list, keeps a chevron; a down host's bot is its row alone. */}
          {!down && (view.lineageCollapsed || (!bot.listsChats && count > 0)) && onToggle ? (
            <Pressable
              onPress={(event) => {
                event.stopPropagation()
                onToggle()
              }}
              accessibilityRole="button"
              accessibilityLabel={
                view.lineageCollapsed
                  ? t('bots.workspaces.show', 'Show {{name}}’s workspaces', {
                      name: item.displayName
                    })
                  : t('bots.workspaces.hide', 'Hide {{name}}’s workspaces', {
                      name: item.displayName
                    })
              }
              accessibilityState={{ expanded: !view.lineageCollapsed }}
              aria-expanded={!view.lineageCollapsed}
              style={styles.fold}
            >
              {view.lineageCollapsed ? (
                // The status of its most urgent live workspace, then how many it has in all.
                <>
                  {bot.foldLive ? <AgentSpinner status={bot.foldLive} /> : null}
                  {count > 0 ? <Text style={styles.count}>{count}</Text> : null}
                </>
              ) : null}
              <Chevron size={14} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </>
      }
    />
  )
}

/** A group in the Bots list: its members' faces, then the room's newest post. */
export function MobileBotGroupRow({
  item,
  facts,
  isReadOnly,
  divider = false,
  fullDivider = false,
  onPress,
  onLongPress
}: {
  item: Worktree
  facts: MobileBotGroupRowFacts
  isReadOnly: boolean
  divider?: boolean
  fullDivider?: boolean
  onPress: () => void
  onLongPress?: () => void
}) {
  const t = useMobileTranslation()
  const now = useSharedNow(30_000)
  const line = mobileBotGroupLine(
    facts.group,
    facts.members.length + (facts.group.remoteMembers?.length ?? 0),
    t
  )
  return (
    <MobileBotRowView
      avatar={
        <>
          <MobileBotFaceStack faces={facts.members} />
          <MobileBotRowStatus dot={facts.dot} />
        </>
      }
      title={item.displayName}
      unread={item.unread}
      preview={line.text}
      age={line.at === null ? null : formatTimeAgo(line.at, now, t)}
      active={item.isActive}
      divider={divider}
      fullDivider={fullDivider}
      disabled={isReadOnly}
      onPress={onPress}
      onLongPress={
        onLongPress
          ? () => {
              triggerMediumImpact()
              onLongPress()
            }
          : undefined
      }
    />
  )
}

/** The Bots list's row, a bot's or a group's: picture, name, then its newest line and how long ago. */
export function MobileBotRowView({
  avatar,
  title,
  assistant = false,
  unread,
  preview,
  previewBold,
  asking = false,
  previewLeading = null,
  age,
  active = false,
  dimmed = false,
  divider = false,
  fullDivider = false,
  disabled = false,
  onPress,
  onLongPress,
  titleTrailing = null
}: {
  avatar: React.ReactNode
  title: string
  /** The permanent personal assistant: a quiet "Assistant" after its name. */
  assistant?: boolean
  unread: boolean
  preview: string
  /** Search's matched words in the preview, drawn bold. */
  previewBold?: readonly BotSearchRange[]
  /** The line says what waits on the owner, in the asking colour. */
  asking?: boolean
  /** Drawn before the preview, e.g. a server bot's computer. */
  previewLeading?: React.ReactNode
  age: string | null
  active?: boolean
  dimmed?: boolean
  /** A hairline above it, from its text's edge: the Bots list's rows draw their own, since a
   *  bot's chats and lines under it have none. */
  divider?: boolean
  /** The row after the assistant: a line across the list's full width, so the assistant stands apart. */
  fullDivider?: boolean
  disabled?: boolean
  onPress: () => void
  onLongPress?: () => void
  titleTrailing?: React.ReactNode
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const reduceMotion = useReduceMotion()
  const t = useMobileTranslation()
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      disabled={disabled}
      {...longPressAccessibility(onLongPress, t('bots.options.show', 'Options'))}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        assistant ? t('bots.row.assistant', 'Assistant') : '',
        preview,
        unread ? t('bots.chats.unread', 'Unread') : ''
      ]
        .filter(Boolean)
        .join(', ')}
      style={active ? styles.active : undefined}
    >
      {({ pressed }) => (
        <MotionView
          style={[
            styles.row,
            pressFeedbackStyle('row', pressed, { fill: colors.translucentFill, reduceMotion })
          ]}
        >
          {fullDivider ? (
            <View style={styles.fullDivider} />
          ) : divider ? (
            <View style={styles.divider} />
          ) : null}
          <View style={styles.avatar}>{avatar}</View>
          <View style={styles.main}>
            <View style={styles.titleRow}>
              <Text
                numberOfLines={1}
                style={[styles.title, unread && styles.unread, dimmed && styles.titleDimmed]}
              >
                {title}
              </Text>
              {assistant ? (
                <Text style={styles.assistant} numberOfLines={1}>
                  {t('bots.row.assistant', 'Assistant')}
                </Text>
              ) : null}
              <View style={styles.titleTrailing}>{titleTrailing}</View>
            </View>
            <View style={styles.activity}>
              {previewLeading}
              <Text
                numberOfLines={1}
                style={[
                  styles.preview,
                  dimmed && styles.previewDimmed,
                  asking && styles.previewAsking
                ]}
              >
                {previewBold ? <BotSearchMatches text={preview} ranges={previewBold} /> : preview}
              </Text>
              {age ? <Text style={styles.age}>{age}</Text> : null}
            </View>
          </View>
        </MotionView>
      )}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: dense(spacing.sm),
    minHeight: denseRow(64)
  },
  avatar: { position: 'relative', flexShrink: 0 },
  divider: {
    position: 'absolute',
    top: 0,
    right: 0,
    // The title's edge: the row's padding, the 32 pt picture and its gap.
    left: spacing.lg + 32 + spacing.md,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator
  },
  fullDivider: {
    position: 'absolute',
    top: 0,
    right: spacing.lg,
    left: spacing.lg,
    height: 1,
    backgroundColor: colors.separator
  },
  main: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { ...type.rowTitle, flexShrink: 1, fontWeight: '500', color: colors.textPrimary },
  assistant: { ...type.meta, flexShrink: 0, color: colors.textMuted },
  // Right-aligned, so each row's counts and state line up whatever its name's length.
  titleTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginLeft: 'auto',
    flexShrink: 0
  },
  unread: { fontWeight: '600' },
  // Paused or offline: greyer text at full opacity, the line naming the state.
  titleDimmed: { color: colors.textSecondary },
  fold: {
    minWidth: 44,
    minHeight: 44,
    marginVertical: -12,
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'center',
    justifyContent: 'flex-end'
  },
  count: { ...type.meta, color: colors.textMuted },
  activity: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxs },
  preview: { ...type.rowSubtitle, flex: 1, color: colors.textSecondary },
  previewDimmed: { color: colors.textMuted },
  previewAsking: { color: colors.agentQuestion },
  age: { ...type.meta, color: colors.textMuted },
  active: { backgroundColor: colors.bgPanel }
}))
