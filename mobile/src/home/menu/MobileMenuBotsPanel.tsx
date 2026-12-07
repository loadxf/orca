import { Bot } from 'lucide-react-native'
import { useMemo } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { MobileBotsListEnd } from '../../bots/MobileBotsSectionHeader'
import { PageTitle } from '../../components/nav-bar/PageTitle'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { layout, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { HomeBotRow } from '../bots/home-bot-rows'
import { spansComputers } from '../bots/MobileHomeBotRow'
import {
  MobileHomeBotGroups,
  MobileHomeFrozenAssistant,
  useFrozenAssistantList
} from '../bots/MobileHomeFrozenAssistant'
import { homeBotsNotice } from '../pages/home-bots-notice'
import { MobileHomePageEmpty } from '../pages/MobileHomePageEmpty'
import type { MobileHomeData } from '../use-mobile-home-data'

/**
 * The menu drawer's bots, slid out over a chat from its Bots button: Home's Bots page rows, the
 * assistant first, and a tap starts a new chat with the bot, as on Home.
 */
export function MobileMenuBotsPanel(props: {
  data: MobileHomeData
  topInset: number
  /** Space the bar under the list covers. */
  bottomInset: number
  onOpenBot: (row: HomeBotRow) => void
  /** A bot's long press: its options. */
  onBotOptions?: (row: HomeBotRow) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { bots } = props.data
  const { rows } = bots
  const { frozen, computers, frozenComputer } = useFrozenAssistantList(rows)
  const grouped = useMemo(() => spansComputers(rows), [rows])
  const notice = useMemo(() => homeBotsNotice(bots, t), [bots, t])
  const empty =
    notice.kind === 'waiting' ? (
      <View style={styles.waiting}>
        <ActivityIndicator size="small" color={colors.textSecondary} />
      </View>
    ) : notice.kind === 'empty' ? (
      <MobileHomePageEmpty icon={Bot} title={notice.title} message={notice.message} />
    ) : notice.kind === 'update' ? (
      <MobileHomePageEmpty
        icon={Bot}
        title={t('home.bots.needsNewerOrca', 'Bots need a newer version.')}
      />
    ) : (
      // A paired computer with none says why under it, in the list's end lines.
      <MobileHomePageEmpty
        icon={Bot}
        title={t('home.bots.noBotsTitle', 'No bots yet')}
        message={
          props.data.hostCatalog.length === 0
            ? t('home.bots.pairComputer', 'Pair a computer to see its bots here.')
            : undefined
        }
      />
    )
  // Clear of the status bar in a view of its own, so rows and the frozen assistant never scroll under it.
  return (
    <View style={[styles.fill, { paddingTop: props.topInset }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: props.bottomInset + spacing.lg }}
        // The frozen assistant is the child after the title, as on the Bots page.
        stickyHeaderIndices={frozen ? [1] : undefined}
      >
        <PageTitle title={t('home.tabs.bots', 'Bots')} />
        {frozen ? (
          <MobileHomeFrozenAssistant
            row={frozen}
            heading={
              grouped && frozenComputer
                ? { title: frozenComputer.label, count: frozenComputer.rows.length }
                : null
            }
            continued={!grouped || computers[0]?.placeKey === frozenComputer?.placeKey}
            onOpen={props.onOpenBot}
            onOptions={props.onBotOptions}
          />
        ) : null}
        <View style={styles.content}>
          {rows.length === 0 ? (
            empty
          ) : (
            <MobileHomeBotGroups
              rows={frozen ? rows.slice(1) : rows}
              computers={grouped ? computers : null}
              frozenPlaceKey={frozen ? (frozenComputer?.placeKey ?? null) : undefined}
              onOpen={props.onOpenBot}
              onOptions={props.onBotOptions}
            />
          )}
          {notice.kind === 'lines' && notice.lines.length > 0 ? (
            <MobileBotsListEnd lines={notice.lines} underRows={rows.length > 0} />
          ) : null}
        </View>
      </ScrollView>
    </View>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  fill: { flex: 1 },
  content: { paddingHorizontal: layout.screenInset },
  waiting: { paddingVertical: spacing.xl, alignItems: 'center' }
}))
