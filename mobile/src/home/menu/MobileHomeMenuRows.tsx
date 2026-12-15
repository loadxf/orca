import {
  Bell,
  Bot,
  CalendarClock,
  FileText,
  FolderGit2,
  ListTodo,
  Monitor,
  type LucideIcon
} from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { denseRow } from '../../theme/mobile-density-scale'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { HomeMenuPage } from './MobileHomeMenuPage'

/** What the menu's rows say at a glance; each opens its page. */
export type HomeMenuCounts = Readonly<{
  needsMe: number
  bots: number
  /** Chats working or waiting, across every computer. */
  active: number
  computers: number
  online: number
}>

/** The menu's places, in the owner's order: what needs them first, then everything they run. */
export function MobileHomeMenuRows(props: {
  counts: HomeMenuCounts
  desktopReviewPending: boolean
  /** The page showing beside the menu. */
  selected: HomeMenuPage | null
  onOpen: (page: HomeMenuPage) => void
  /** A computer's Tasks screen; absent until a computer is connected. */
  onOpenTasks?: () => void
}) {
  const t = useMobileTranslation()
  const { counts } = props
  const computersValue =
    counts.computers === 0
      ? undefined
      : counts.computers === 1
        ? counts.online === 1
          ? t('home.menu.online', 'Online')
          : t('home.menu.offline', 'Offline')
        : t('home.menu.onlineOf_other', '{{online}} of {{count}} online', {
            online: counts.online,
            count: counts.computers
          })
  return (
    <View>
      <MenuRow
        icon={Bell}
        title={t('home.menu.needsMe', 'Needs me')}
        badge={counts.needsMe}
        desktopReviewPending={props.desktopReviewPending}
        selected={props.selected === 'needs-me'}
        onPress={() => props.onOpen('needs-me')}
      />
      <MenuRow
        icon={Bot}
        title={t('home.menu.bots', 'Bots')}
        value={counts.bots > 0 ? String(counts.bots) : undefined}
        selected={props.selected === 'bots'}
        onPress={() => props.onOpen('bots')}
      />
      <MenuRow
        icon={FolderGit2}
        title={t('home.menu.projects', 'Projects')}
        value={
          counts.active === 0
            ? undefined
            : counts.active === 1
              ? t('home.menu.activeCount_one', '{{count}} active', { count: counts.active })
              : t('home.menu.activeCount_other', '{{count}} active', { count: counts.active })
        }
        selected={props.selected === 'projects'}
        onPress={() => props.onOpen('projects')}
      />
      {props.onOpenTasks ? (
        <MenuRow
          icon={ListTodo}
          title={t('home.sections.tasks', 'Tasks')}
          selected={false}
          onPress={props.onOpenTasks}
        />
      ) : null}
      <MenuRow
        icon={CalendarClock}
        title={t('home.menu.scheduled', 'Scheduled')}
        selected={props.selected === 'scheduled'}
        onPress={() => props.onOpen('scheduled')}
      />
      <MenuRow
        icon={FileText}
        title={t('home.menu.artifacts', 'Artifacts')}
        selected={props.selected === 'artifacts'}
        onPress={() => props.onOpen('artifacts')}
      />
      <MenuRow
        icon={Monitor}
        title={t('home.menu.computers', 'Computers')}
        value={computersValue}
        selected={props.selected === 'computers'}
        onPress={() => props.onOpen('computers')}
      />
    </View>
  )
}

// A place in the menu, as the Claude app draws one: a line icon and a name, no card behind it.
function MenuRow(props: {
  icon: LucideIcon
  title: string
  value?: string
  /** Something waits there: the needs-you count, in its orange. */
  badge?: number
  desktopReviewPending?: boolean
  /** Its page shows beside the menu. */
  selected: boolean
  onPress: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const Icon = props.icon
  const badge = props.badge ?? 0
  // Whole sentences, so each language orders them its own way.
  const label =
    badge > 0
      ? badge === 1
        ? t('home.menu.placeWaitingLabel_one', '{{place}}, {{count}} waiting', {
            place: props.title,
            count: badge
          })
        : t('home.menu.placeWaitingLabel_other', '{{place}}, {{count}} waiting', {
            place: props.title,
            count: badge
          })
      : props.value
        ? t('home.menu.placeValueLabel', '{{place}}, {{value}}', {
            place: props.title,
            value: props.value
          })
        : props.title
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        props.desktopReviewPending
          ? t(
              'home.needsMe.desktopReviewMenuLabel',
              '{{label}}. An approval needs review in desktop Orca.',
              { label }
            )
          : label
      }
      accessibilityState={{ selected: props.selected }}
      onPress={props.onPress}
      style={({ pressed }) => [styles.row, (pressed || props.selected) && styles.rowPressed]}
    >
      <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon size={22} strokeWidth={1.75} color={colors.textPrimary} />
        {props.desktopReviewPending ? <View style={styles.desktopReviewDot} /> : null}
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {props.title}
      </Text>
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : props.value ? (
        <Text style={styles.value} numberOfLines={1}>
          {props.value}
        </Text>
      ) : null}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: denseRow(52),
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control
  },
  rowPressed: { backgroundColor: colors.translucentFill },
  title: { ...type.field, flex: 1, color: colors.textPrimary },
  value: { ...type.rowValue, color: colors.textMuted, flexShrink: 1 },
  desktopReviewDot: {
    position: 'absolute',
    top: -spacing.xs,
    end: -spacing.xs,
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.agentQuestionText
  },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: spacing.xsm,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.agentQuestion
  },
  badgeText: { ...type.badge, color: colors.onAgentQuestion, fontVariant: ['tabular-nums'] }
}))
