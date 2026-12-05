import { Menu } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Animated as ScrollAnimated, RefreshControl, View } from 'react-native'
import type { AgentListRowHandlers } from '../../agents/MobileAgentListRows'
import { MobileSearchField } from '../../components/controls/MobileSearchField'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import type { HomeBotRow } from '../bots/home-bot-rows'
import { MobileHomeAppMoveBanner } from '../MobileHomeAppMoveBanner'
import { MobileHomeAppUpdateCard } from '../MobileHomeAppUpdateCard'
import { MobileHomeEmptyState } from '../MobileHomeEmptyState'
import {
  MobileHomePageHeader,
  MobileHomePageTitle,
  useMobileHomePageTitle
} from '../pages/MobileHomePageHeader'
import type { MobileHomeData } from '../use-mobile-home-data'
import type { HomeMenuPage } from './MobileHomeMenuPage'
import { MobileHomeMenuRows, type HomeMenuCounts } from './MobileHomeMenuRows'
import { MobileHomeMenuSearchResults } from './MobileHomeMenuSearchResults'
import { MobileHomeRecentChats } from './MobileHomeRecentChats'
import { useLastChat } from './last-chat-store'
import { recentChatRows } from './recent-chats'

/** What the app opens on: search, the places to go, and the latest chats. */
export function MobileHomeMenu(props: {
  data: MobileHomeData
  agentHandlers: AgentListRowHandlers
  /** Space the bar under the list covers. */
  bottomInset: number
  onOpenPage: (page: HomeMenuPage) => void
  onOpenBot: (row: HomeBotRow) => void
  onPairDesktop: () => void
  onPastePairingCode: (code: string) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const [query, setQuery] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const tabTitle = useMobileHomePageTitle({ refreshable: true })
  const title = t('home.menu.title', 'Orca')
  const header = (
    <MobileHomePageHeader title={title} tabTitle={tabTitle} leading={<BackToChatButton />} />
  )
  const pageTitle = <MobileHomePageTitle title={title} tabTitle={tabTitle} />
  const recent = useMemo(() => recentChatRows(data.agentList), [data.agentList])
  const { bots, agentsNeedingYou, activeAgents, sortedHosts, hostStates } = data
  const counts = useMemo((): HomeMenuCounts => {
    // A bot's own chats count once, in its row's Needs you.
    const agentsOutsideBots = agentsNeedingYou.filter((row) => row.entry.bot === undefined).length
    return {
      needsMe: bots.needsYou + agentsOutsideBots,
      bots: bots.rows.length,
      active: activeAgents.length,
      computers: sortedHosts.length,
      online: sortedHosts.filter((host) => hostStates[host.id] === 'connected').length
    }
  }, [bots, agentsNeedingYou, activeAgents, sortedHosts, hostStates])

  // Keychain reads can outlast the splash; show the title instead of a blank frame.
  if (!data.homeListsReady) {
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
  const searching = query.trim() !== ''
  return (
    <>
      {header}
      <ScrollAnimated.ScrollView
        {...tabTitle.scrollProps}
        contentContainerStyle={[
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
        {pageTitle}
        <View style={styles.content}>
          <MobileSearchField
            value={query}
            onChangeText={setQuery}
            placeholder={t('home.menu.searchPlaceholder', 'Search bots and chats')}
            style={styles.search}
          />
          {searching ? (
            <MobileHomeMenuSearchResults
              query={query}
              data={data}
              handlers={props.agentHandlers}
              onOpenBot={props.onOpenBot}
              onClear={() => setQuery('')}
            />
          ) : (
            <>
              <MobileHomeAppMoveBanner />
              <MobileHomeMenuRows counts={counts} onOpen={props.onOpenPage} />
              <MobileHomeRecentChats
                rows={recent}
                hosts={sortedHosts}
                now={data.agentList.now}
                handlers={props.agentHandlers}
                onViewAll={() => props.onOpenPage('chats')}
              />
              <MobileHomeAppUpdateCard />
            </>
          )}
        </View>
      </ScrollAnimated.ScrollView>
    </>
  )
}

/** The chat's own menu button, mirrored here: pressing it again goes back to the chat it came from. */
function BackToChatButton() {
  const t = useMobileTranslation()
  const lastChat = useLastChat()
  const openMobileSession = useOpenMobileSession()
  if (!lastChat) {
    return null
  }
  const { params } = lastChat
  return (
    <NavBarButton
      icon={Menu}
      accessibilityLabel={
        params.name
          ? t('home.menu.backToNamedChat', 'Back to {{chat}}', { chat: params.name })
          : t('home.menu.backToChat', 'Back to the last chat')
      }
      onPress={() => openMobileSession(params)}
    />
  )
}

const stylesSheet = themedStyleSheet(() => ({
  content: { paddingHorizontal: spacing.lg },
  search: { marginBottom: spacing.lg }
}))
