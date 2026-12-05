import {
  BellDot,
  Bot,
  CalendarClock,
  FileText,
  FolderGit2,
  Monitor,
  type LucideIcon
} from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { radii, spacing, type } from '../../theme/mobile-theme'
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
  onOpen: (page: HomeMenuPage) => void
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
        : t('home.menu.onlineOf', '{{online}} of {{total}} online', {
            online: counts.online,
            total: counts.computers
          })
  return (
    <View>
      <MenuRow
        icon={BellDot}
        title={t('home.menu.needsMe', 'Needs me')}
        badge={counts.needsMe}
        onPress={() => props.onOpen('needs-me')}
      />
      <MenuRow
        icon={Bot}
        title={t('home.menu.bots', 'Bots')}
        value={counts.bots > 0 ? String(counts.bots) : undefined}
        onPress={() => props.onOpen('bots')}
      />
      <MenuRow
        icon={FolderGit2}
        title={t('home.menu.projects', 'Projects')}
        value={
          counts.active > 0
            ? t('home.menu.activeCount', '{{count}} active', { count: counts.active })
            : undefined
        }
        onPress={() => props.onOpen('projects')}
      />
      <MenuRow
        icon={CalendarClock}
        title={t('home.menu.scheduled', 'Scheduled')}
        onPress={() => props.onOpen('scheduled')}
      />
      <MenuRow
        icon={FileText}
        title={t('home.menu.artifacts', 'Artifacts')}
        onPress={() => props.onOpen('artifacts')}
      />
      <MenuRow
        icon={Monitor}
        title={t('home.menu.computers', 'Computers')}
        value={computersValue}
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
  onPress: () => void
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const Icon = props.icon
  const badge = props.badge ?? 0
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        badge > 0
          ? `${props.title}, ${badge}`
          : props.value
            ? `${props.title}, ${props.value}`
            : props.title
      }
      onPress={props.onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <Icon size={22} strokeWidth={1.75} color={colors.textPrimary} />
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
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control
  },
  rowPressed: { backgroundColor: colors.translucentFill },
  title: { ...type.detailTitle, fontWeight: '400', flex: 1, color: colors.textPrimary },
  value: { ...type.rowValue, color: colors.textMuted, flexShrink: 1 },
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
