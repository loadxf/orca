import {
  BellDot,
  Bot,
  CalendarClock,
  FileText,
  FolderGit2,
  Monitor,
  type LucideIcon
} from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { ListGroup, ListRow, LIST_ROW_PADDING } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { radii, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { homeListStylesSheet } from '../home-list-styles'
import type { HomeMenuPage } from './MobileHomeMenuPage'

const TILE = 30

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
  const list = useThemedStyles(homeListStylesSheet)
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
  const row = (
    page: HomeMenuPage,
    title: string,
    icon: LucideIcon,
    extra: { value?: string; accessory?: ReactNode; label?: string } = {}
  ) => (
    <ListRow
      key={page}
      title={title}
      emphasis="content"
      leading={<MenuTile icon={icon} urgent={page === 'needs-me' && counts.needsMe > 0} />}
      value={extra.value}
      accessory={extra.accessory}
      accessibilityLabel={extra.label}
      navigates
      onPress={() => props.onOpen(page)}
    />
  )
  const needsMeTitle = t('home.menu.needsMe', 'Needs me')
  return (
    <ListGroup separatorInset={LIST_ROW_PADDING + TILE + spacing.md}>
      {row(
        'needs-me',
        needsMeTitle,
        BellDot,
        counts.needsMe > 0
          ? {
              accessory: (
                <View style={list.countBadge}>
                  <Text style={list.countBadgeText}>{counts.needsMe}</Text>
                </View>
              ),
              label: `${needsMeTitle}, ${counts.needsMe}`
            }
          : { value: t('home.menu.allClear', 'All clear') }
      )}
      {row('bots', t('home.menu.bots', 'Bots'), Bot, {
        value: counts.bots > 0 ? String(counts.bots) : undefined
      })}
      {row('projects', t('home.menu.projects', 'Projects'), FolderGit2, {
        value:
          counts.active > 0
            ? t('home.menu.activeCount', '{{count}} active', { count: counts.active })
            : undefined
      })}
      {row('scheduled', t('home.menu.scheduled', 'Scheduled'), CalendarClock)}
      {row('artifacts', t('home.menu.artifacts', 'Artifacts'), FileText)}
      {row('computers', t('home.menu.computers', 'Computers'), Monitor, {
        value: computersValue
      })}
    </ListGroup>
  )
}

// Every place on a neutral tile; Needs me takes the needs-you orange while something waits.
function MenuTile(props: { icon: LucideIcon; urgent: boolean }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const Icon = props.icon
  return (
    <View style={[styles.tile, props.urgent && styles.tileUrgent]}>
      <Icon size={17} color={props.urgent ? colors.agentQuestion : colors.textPrimary} />
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radii.tile,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.translucentFill
  },
  tileUrgent: { backgroundColor: colors.agentQuestionTint }
}))
