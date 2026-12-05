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

/** The sidebar button in the menu's corner: back to the chat the menu came from. */
export type HomeMenuPanelButton = Readonly<{ accessibilityLabel: string; onPress: () => void }>

/** What the app opens on, and what slides over a chat: the places to go and the latest chats. */
export function MobileHomeMenu(props: {
  data: MobileHomeData
  /** Space the bar under the list covers. */
  bottomInset: number
  panel?: HomeMenuPanelButton | null
  /** The page showing beside the menu, marked in its rows; null when pages slide over it. */
  selectedPage?: HomeMenuPage | null
  onOpenPage: (page: HomeMenuPage) => void
  onOpenChat: (row: AgentListRow) => void
  onOpenBot: (row: HomeBotRow) => void
  onPairDesktop: () => void
  onPastePairingCode: (code: string) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [refreshing, setRefreshing] = useState(false)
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
  const paired = data.homeListsReady && data.hostCatalog.length > 0
  const closeSearch = () => {
    setSearching(false)
    setQuery('')
  }

  // Back closes search before it leaves the menu.
  useEffect(() => {
    if (!searching) {
      return undefined
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSearching(false)
      setQuery('')
      return true
    })
    return () => subscription.remove()
  }, [searching])
  // On a wide screen the header keeps to the list's column.
  const column = isWideLayout ? [styles.column, { maxWidth: contentMaxWidth }] : null

  const header = searching ? (
    <View style={[styles.header, column]}>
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
  ) : (
    // The page is grey, so the round buttons take the fill that reads on it.
    <NavBarButtonOnSheetContext value>
      <View style={[styles.header, column]}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {t('home.menu.title', 'Orca')}
        </Text>
        {paired ? (
          <NavBarButton
            icon={Search}
            accessibilityLabel={t('home.menu.search', 'Search')}
            onPress={() => setSearching(true)}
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

  // Keychain reads can outlast the splash; show the title instead of a blank frame.
  if (!data.homeListsReady) {
    return header
  }
  if (data.hostCatalog.length === 0) {
    return (
      <>
        {header}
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
      {header}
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
            onOpenBot={props.onOpenBot}
            onClear={() => setQuery('')}
          />
        ) : searching ? (
          // Until something is typed, every chat to pick from.
          <MobileHomeRecentChats rows={recent} onOpen={props.onOpenChat} />
        ) : (
          <>
            <View style={styles.notice}>
              <MobileHomeAppMoveBanner />
            </View>
            <MobileHomeMenuRows
              counts={counts}
              selected={props.selectedPage ?? null}
              onOpen={props.onOpenPage}
            />
            <MobileHomeRecentChats
              rows={recent}
              onOpen={props.onOpenChat}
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
