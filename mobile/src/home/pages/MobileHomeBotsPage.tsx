import { Bot, Plus, Users } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Animated as ScrollAnimated,
  View,
  type HostInstance
} from 'react-native'
import { MobileBotsListEnd } from '../../bots/MobileBotsSectionHeader'
import { useHomeBotOptions } from '../bots/use-home-bot-options'
import { HostUpdateNotice } from '../../host-update-notice/HostUpdateNotice'
import { MobileNoMatchState } from '../../components/feedback/MobileStateView'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { SectionIconButton } from '../../components/list/SectionIconButton'
import { useHomePanes } from '../menu/home-panes'
import { PullDownMenu } from '../../components/nav-bar/PullDownMenu'
import type { ActionSheetAction } from '../../components/sheets/ActionSheetModal'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { layout, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { HomeBotRow } from '../bots/home-bot-rows'
import { homeBotsNotice } from './home-bots-notice'
import { spansComputers } from '../bots/MobileHomeBotRow'
import {
  MobileHomeBotGroups,
  MobileHomeFrozenAssistant,
  useFrozenAssistantList
} from '../bots/MobileHomeFrozenAssistant'
import { useHomeNewGroup } from '../bots/use-home-new-group'
import type { MobileHomeData } from '../use-mobile-home-data'
import {
  DEFAULT_HOME_BOTS_FILTER,
  filterHomeBotRows,
  homeBotsFilterCount,
  MobileHomeBotsBottomBar
} from './MobileHomeBotsBottomBar'
import { MobileHomePageEmpty } from './MobileHomePageEmpty'
import { HomeBotsUpdateRows, homeBotsUpdateTarget } from './MobileHomeBotsUpdateRows'
import {
  MobileHomePageHeader,
  MobileHomePageTitle,
  useMobileHomePageTitle
} from './MobileHomePageHeader'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

/** Every bot on every paired computer and the servers they relay, needs-you first. */
export function MobileHomeBotsPage(props: {
  data: MobileHomeData
  bottomInset: number
  /** What the bar and keyboard cover, for Home's toasts. */
  onBarHeightChange: (height: number) => void
  /** Absent when no connected computer takes a new bot. */
  onNewBot?: () => void
  onOpenBot: (row: HomeBotRow) => void
  /** Absent beside the menu, where a page has nothing to go back to. */
  onBack?: () => void
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const tabTitle = useMobileHomePageTitle()
  const title = t('home.tabs.bots', 'Bots')
  const options = useHomeBotOptions()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(DEFAULT_HOME_BOTS_FILTER)
  const [barHeight, setBarHeight] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const newRef = useRef<HostInstance>(null)
  const { onBarHeightChange } = props
  const onBarHeight = useCallback(
    (height: number) => {
      setBarHeight(height)
      onBarHeightChange(height)
    },
    [onBarHeightChange]
  )
  const { allClients } = data
  const clientOf = useCallback(
    (hostId: string) => allClients.find((entry) => entry.hostId === hostId)?.client ?? null,
    [allClients]
  )
  const newGroup = useHomeNewGroup({
    hosts: data.sortedHosts,
    hostStates: data.hostStates,
    botsByHost: data.botsByHost,
    clientOf,
    router: data.router,
    active: true
  })
  const newActions: ActionSheetAction[] = [
    ...(props.onNewBot
      ? [
          {
            id: 'new-bot',
            label: t('bots.section.newBot', 'New bot'),
            icon: Bot,
            closeBeforePress: true,
            onPress: props.onNewBot
          }
        ]
      : []),
    ...(newGroup.available
      ? [
          {
            id: 'new-group',
            label: t('bots.groups.newGroup', 'New group'),
            icon: Users,
            closeBeforePress: true,
            onPress: newGroup.start
          }
        ]
      : [])
  ]
  const newLabel =
    newActions.length === 1 ? newActions[0].label : t('home.bots.new', 'New bot or group')
  // With one choice, + opens it straight away instead of a one-row menu.
  const onNew = newActions.length === 1 ? newActions[0].onPress : () => setMenuOpen(true)
  // Beside the menu (two panes) + joins the title row, as Projects' ⋯ does, so the bar never grows
  // when + turns up once a computer connects; one pane keeps it in the bar (a closed Duo's column).
  const plusInTitle = useHomePanes() !== null && newActions.length > 0
  // Home has no manual order, so Reorder… stays on the computer's page.
  const header = (
    <MobileHomePageHeader
      title={title}
      tabTitle={tabTitle}
      onBack={props.onBack}
      trailing={
        newActions.length > 0 && !plusInTitle ? (
          <NavBarButton
            ref={newRef}
            icon={Plus}
            accessibilityLabel={newLabel}
            active={menuOpen}
            onPress={onNew}
          />
        ) : undefined
      }
    />
  )
  const chrome = (
    <>
      <PullDownMenu
        visible={menuOpen}
        anchorRef={newRef}
        groups={[newActions]}
        onClose={() => setMenuOpen(false)}
      />
      {newGroup.sheets}
    </>
  )
  const pageTitle = (
    <MobileHomePageTitle
      title={title}
      tabTitle={tabTitle}
      accessory={
        plusInTitle ? (
          <>
            <View style={styles.fill} />
            <SectionIconButton
              ref={newRef}
              icon={Plus}
              accessibilityLabel={newLabel}
              onPress={onNew}
            />
          </>
        ) : undefined
      }
    />
  )
  const notice = useMemo(() => homeBotsNotice(data.bots, t), [data.bots, t])
  const { rows } = data.bots
  const shown = useMemo(() => filterHomeBotRows(rows, query, filter), [rows, query, filter])
  // The assistant leads the list and stays frozen at its top while the other bots scroll under it.
  const { frozen, computers, frozenComputer } = useFrozenAssistantList(shown)
  // Grouping follows every listed bot, not the matches, so typing never swaps the rows' wrappers.
  const grouped = useMemo(() => spansComputers(rows), [rows])
  const searchable = rows.length > 0
  // Without its bar (no bots), the page covers nothing at its foot.
  useEffect(() => {
    if (!searchable) {
      onBarHeight(0)
    }
  }, [searchable, onBarHeight])
  if (!data.hostCatalogLoaded) {
    return (
      <>
        {header}
        {pageTitle}
      </>
    )
  }
  if (data.hostCatalog.length === 0) {
    return (
      <>
        {header}
        {pageTitle}
        <MobileHomePageEmpty
          icon={Bot}
          title={t('home.bots.noBotsTitle', 'No bots yet')}
          message={t('home.bots.pairComputer', 'Pair a computer to see its bots here.')}
        />
      </>
    )
  }
  const narrowed = query.trim() !== '' || homeBotsFilterCount(filter) > 0
  const listStyle = [
    { paddingBottom: searchable ? barHeight + spacing.sm : props.bottomInset },
    isWideLayout && {
      maxWidth: contentMaxWidth,
      width: '100%' as const,
      alignSelf: 'center' as const
    }
  ]
  return (
    <>
      {header}
      {notice.kind === 'empty' ? (
        <>
          {pageTitle}
          <MobileHomePageEmpty icon={Bot} title={notice.title} message={notice.message} />
        </>
      ) : notice.kind === 'update' && notice.entries.length === 1 && notice.entries[0] ? (
        <>
          {pageTitle}
          <HostUpdateNotice
            variant="screen"
            feature={t('home.bots.needsNewerOrca', 'Bots need a newer version.')}
            {...homeBotsUpdateTarget(notice.entries[0])}
            bottomInset={props.bottomInset}
          />
        </>
      ) : notice.kind === 'update' ? (
        <ScrollAnimated.ScrollView {...tabTitle.scrollProps} contentContainerStyle={listStyle}>
          {pageTitle}
          <View style={styles.content}>
            <HomeBotsUpdateRows entries={notice.entries} />
          </View>
        </ScrollAnimated.ScrollView>
      ) : (
        <ScrollAnimated.ScrollView
          {...tabTitle.scrollProps}
          contentContainerStyle={listStyle}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          // The frozen assistant is the child after the title.
          stickyHeaderIndices={frozen ? [1] : undefined}
        >
          {pageTitle}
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
              onOptions={options.open}
            />
          ) : null}
          <View style={styles.content}>
            {shown.length === 0 && narrowed ? (
              <MobileNoMatchState
                onClear={() => {
                  setQuery('')
                  setFilter(DEFAULT_HOME_BOTS_FILTER)
                }}
                clearLabel={
                  homeBotsFilterCount(filter) > 0
                    ? t('home.bots.clearSearchAndFilters', 'Clear search and filters')
                    : undefined
                }
              />
            ) : shown.length > 0 ? (
              <MobileHomeBotGroups
                rows={frozen ? shown.slice(1) : shown}
                computers={grouped ? computers : null}
                frozenPlaceKey={frozen ? (frozenComputer?.placeKey ?? null) : undefined}
                onOpen={props.onOpenBot}
                onOptions={options.open}
              />
            ) : null}
            {narrowed ? null : notice.kind === 'waiting' ? (
              <View style={styles.connecting}>
                <ActivityIndicator size="small" color={colors.textSecondary} />
              </View>
            ) : (
              <>
                {rows.length === 0 ? (
                  <MobileHomePageEmpty
                    icon={Bot}
                    title={t('home.bots.noBotsTitle', 'No bots yet')}
                    message={
                      props.onNewBot
                        ? t('home.bots.makeOne', 'Tap + to make one.')
                        : t('home.bots.pairComputer', 'Pair a computer to see its bots here.')
                    }
                  />
                ) : null}
                {notice.lines.length > 0 ? (
                  <MobileBotsListEnd lines={notice.lines} underRows={rows.length > 0} />
                ) : null}
                {notice.updates.length > 0 ? <HomeBotsUpdateRows entries={notice.updates} /> : null}
              </>
            )}
          </View>
        </ScrollAnimated.ScrollView>
      )}
      {searchable ? (
        <MobileHomeBotsBottomBar
          query={query}
          onQueryChange={setQuery}
          filter={filter}
          onFilterChange={setFilter}
          onCoveredHeightChange={onBarHeight}
          bottomInset={props.bottomInset}
        />
      ) : null}
      {chrome}
      {options.sheet}
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  // Grouped like the Feed's Bots section: inset groups on the grey page.
  content: { paddingHorizontal: layout.screenInset },
  connecting: { alignItems: 'center', paddingVertical: spacing.xl, marginTop: 32 },
  fill: { flex: 1 }
}))
