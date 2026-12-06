import { PanelLeft, Search } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import {
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native'
import type { AgentListRow } from '../../agents/agent-list-rows'
import { MobileSearchField } from '../../components/controls/MobileSearchField'
import { NavBarButton, NavBarButtonOnSheetContext } from '../../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { useTopChromeSpace } from '../../layout/use-top-chrome-space'
import { pressedStyle, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { HomeBotRow } from '../bots/home-bot-rows'
import { MobileHomeAppMoveBanner } from '../MobileHomeAppMoveBanner'
import { MobileHomeAppUpdateCard } from '../MobileHomeAppUpdateCard'
import { MobileHomeEmptyState } from '../MobileHomeEmptyState'
import type { MobileHomeData } from '../use-mobile-home-data'
import type { HomeMenuPage } from './MobileHomeMenuPage'
import { MobileHomeMenuRows, type HomeMenuCounts } from './MobileHomeMenuRows'
import { MobileHomeMenuSearchResults } from './MobileHomeMenuSearchResults'
import { MobileHomeRecentChats } from './MobileHomeRecentChats'
import { needsMeChats } from './needs-me'
import { recentChatRows } from './recent-chats'
import type { HomeMenuSearch } from './use-home-menu-search'

/** The sidebar button in the menu's corner: back to the chat the menu came from. */
export type HomeMenuPanelButton = Readonly<{ accessibilityLabel: string; onPress: () => void }>

/** What the app opens on, and what slides over a chat: the places to go and the latest chats. */
export function MobileHomeMenu(props: {
  data: MobileHomeData
  /** Space the bar under the list covers. */
  bottomInset: number
  /** Room above the header: the window's top inset, which the header shares where it can. */
  topInset: number
  search: HomeMenuSearch
  /** The header's buttons are in a side status column (a closed iPhone Duo's), so it shows none. */
  buttonsInRail?: boolean
  /** The retired Android build's move-app banner; off where its screen would open unseen. */
  appMoveBanner?: boolean
  panel?: HomeMenuPanelButton | null
  /** The page showing beside the menu, marked in its rows; null when pages slide over it. */
  selectedPage?: HomeMenuPage | null
  onOpenPage: (page: HomeMenuPage) => void
  onOpenChat: (row: AgentListRow) => void
  /** A Recents row's long press: the chat's options sheet. */
  onChatOptions?: (row: AgentListRow) => void
  onOpenBot: (row: HomeBotRow) => void
  /** A bot's long press opens its options; off in the drawer, whose picks are carried out by Home. */
  botOptions?: boolean
  onPairDesktop: () => void
  onPastePairingCode: (code: string) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const { searching, query, setQuery, open: openSearch, close: closeSearch } = props.search
  const [refreshing, setRefreshing] = useState(false)
  // Beside the clock in an open iPhone Duo's top strip, as Claude's sidebar header sits there.
  const topChrome = useTopChromeSpace({ acrossArea: true })
  const band = topChrome.space
  const recent = useMemo(() => recentChatRows(data.agentList), [data.agentList])
  const { bots, agentsNeedingYou, activeAgents, sortedHosts, hostStates, worktreeInfo } = data
  const counts = useMemo((): HomeMenuCounts => {
    // A bot's own chats and its workers count once, in its row's Needs you.
    const chatsOutsideBots = needsMeChats({ agentsNeedingYou, bots, worktreeInfo }).length
    return {
      needsMe: bots.needsYou + chatsOutsideBots,
      bots: bots.rows.length,
      active: activeAgents.length,
      computers: sortedHosts.length,
      online: sortedHosts.filter((host) => hostStates[host.id] === 'connected').length
    }
  }, [bots, agentsNeedingYou, activeAgents, sortedHosts, hostStates, worktreeInfo])
  const paired = menuSearchable(data)

  // Back closes search before it leaves the menu.
  useEffect(() => {
    if (!searching) {
      return undefined
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSearch()
      return true
    })
    return () => subscription.remove()
  }, [searching, closeSearch])
  // On a wide screen the header keeps to the list's column.
  const column = isWideLayout ? [styles.column, { maxWidth: contentMaxWidth }] : null
  const inBand = band
    ? {
        minHeight: band.minHeight,
        paddingTop: band.top,
        paddingLeft: Math.max(spacing.lgx, band.left),
        // Clear of the clock by the gap its own items keep.
        paddingRight: band.right > spacing.lgx ? band.right + spacing.sm : spacing.lgx
      }
    : null

  // With its buttons in the side column the title bar goes, so the list starts at the top.
  const header = searching ? (
    <View style={[styles.header, column, inBand]}>
      <MobileSearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('home.menu.searchPlaceholder', 'Search bots and chats')}
        autoFocus
        style={styles.searchField}
      />
      <Pressable
        accessibilityRole="button"
        onPress={closeSearch}
        style={({ pressed }) => [styles.cancelTarget, pressed && pressedStyle]}
      >
        <Text style={styles.cancel}>{t('common.cancel', 'Cancel')}</Text>
      </Pressable>
    </View>
  ) : props.buttonsInRail ? null : (
    // The page is grey, so the round buttons take the fill that reads on it.
    <NavBarButtonOnSheetContext value>
      <View style={[styles.header, column, inBand]}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {t('home.menu.title', 'Orca')}
        </Text>
        {paired ? (
          <NavBarButton
            icon={Search}
            accessibilityLabel={t('home.menu.search', 'Search')}
            onPress={openSearch}
          />
        ) : null}
        {props.panel ? (
          <NavBarButton
            icon={PanelLeft}
            accessibilityLabel={props.panel.accessibilityLabel}
            onPress={props.panel.onPress}
          />
        ) : null}
      </View>
    </NavBarButtonOnSheetContext>
  )

  // Measured from the window's top, so it can tell whether it may share the strip there.
  const top = (
    <View
      ref={topChrome.ref}
      onLayout={topChrome.onLayout}
      style={(!band || !header) && { paddingTop: props.topInset }}
    >
      {header}
    </View>
  )

  // Keychain reads can outlast the splash; show the title instead of a blank frame.
  if (!data.homeListsReady) {
    return top
  }
  if (data.hostCatalog.length === 0) {
    return (
      <>
        {top}
        <MobileHomeEmptyState
          contentMaxWidth={contentMaxWidth}
          isWideLayout={isWideLayout}
          onScanCode={props.onPairDesktop}
          onPasteCode={props.onPastePairingCode}
        />
      </>
    )
  }
  // Pull to refresh reads every connected computer's agents and workspaces again.
  const refresh = () => {
    setRefreshing(true)
    void data.refreshAgents().finally(() => setRefreshing(false))
  }
  return (
    <>
      {top}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: props.bottomInset + spacing.lg },
          isWideLayout && { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.textSecondary}
            colors={[colors.textSecondary]}
          />
        }
      >
        {searching && query.trim() !== '' ? (
          <MobileHomeMenuSearchResults
            query={query}
            data={data}
            onOpenChat={props.onOpenChat}
            onChatOptions={props.onChatOptions}
            onOpenBot={props.onOpenBot}
            botOptions={props.botOptions !== false}
            onClear={() => setQuery('')}
          />
        ) : searching ? (
          // Until something is typed, every chat to pick from.
          <MobileHomeRecentChats
            rows={recent}
            onOpen={props.onOpenChat}
            onLongPress={props.onChatOptions}
          />
        ) : (
          <>
            {props.appMoveBanner === false ? null : (
              <View style={styles.notice}>
                <MobileHomeAppMoveBanner />
              </View>
            )}
            <MobileHomeMenuRows
              counts={counts}
              selected={props.selectedPage ?? null}
              onOpen={props.onOpenPage}
            />
            <MobileHomeRecentChats
              rows={recent}
              onOpen={props.onOpenChat}
              onLongPress={props.onChatOptions}
              onViewAll={() => props.onOpenPage('chats')}
            />
            <View style={styles.notice}>
              <MobileHomeAppUpdateCard />
            </View>
          </>
        )}
      </ScrollView>
    </>
  )
}

/** Search finds bots and chats, so it shows once a computer is paired. */
export function menuSearchable(data: MobileHomeData): boolean {
  return data.homeListsReady && data.hostCatalog.length > 0
}

const stylesSheet = themedStyleSheet((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 64,
    // The rows' own inset, so the title starts where their icons do.
    paddingHorizontal: spacing.lgx,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator
  },
  column: { width: '100%', alignSelf: 'center' },
  title: { ...type.pageTitle, flex: 1, color: colors.textPrimary },
  searchField: { flex: 1 },
  cancel: { ...type.navAction, color: colors.accentBlue },
  cancelTarget: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  content: { paddingTop: spacing.sm, paddingHorizontal: spacing.xs },
  notice: { paddingHorizontal: spacing.md }
}))
