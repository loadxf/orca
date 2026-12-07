import { useRef, useState, useSyncExternalStore } from 'react'
import { StyleSheet, View, type HostInstance } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { GestureDetector } from 'react-native-gesture-handler'
import {
  ChevronLeft,
  MoreHorizontal,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react-native'
import { MobileBotAvatar } from '../bots/MobileBotAvatar'
import { NavBar, NavBarRefreshLine } from '../components/nav-bar/NavBar'
import { useRefreshHint } from '../query/refresh-hint'
import { NAV_BAR_BUTTON_SIZE, NavBarButton } from '../components/nav-bar/NavBarButton'
import { MobileSessionHeaderMoreMenu } from './MobileSessionHeaderMoreMenu'
import { MobileSessionTitleBlock } from './MobileSessionTitleBlock'
import { MobileSessionTabMark } from './tabs/MobileSessionTabMark'
import { MobileSessionTabsButton } from './tabs/MobileSessionTabsButton'
import { isForkedChatTab } from './tabs/mobile-session-tab-rows'
import {
  useMobileSessionTabSummaries,
  usePublishTabSummaries,
  type MobileSessionTabSummaryChannel
} from './tabs/use-mobile-session-tab-summaries'
import { useNow } from '../hooks/use-now'
import type { MobileSessionSidebar } from './tabs/use-mobile-session-sidebar'
import { mobileForkAccessibleName } from './fork/mobile-fork-marked-name'
import { stylesSheet } from './mobile-session-styles'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { MobileSessionController } from './use-mobile-session-controller'
import { useTopChromeSpace } from '../layout/use-top-chrome-space'
import { useKeyboardPersistingTaps } from '../platform/keyboard/keyboard-persisting-taps'
import { useMenuDrawerGrant } from './use-menu-drawer-grant'
import { useSessionHeaderRail } from './use-session-header-rail'
import { MENU_BOTS_PANEL_HREF } from '../home/menu/menu-drawer-panel'
import { sessionTabCount } from './session-tab-count'
import type {
  BridgeHeaderRailAnchor,
  BridgeHeaderRailButton
} from '../mobile-web-shell/bridge/native-capabilities/bridge-header-rail'

/** One 52 pt bar: Back or the app's menu, the open tab (the workspace under it), ⋯, and the tab count that opens the sidebar. */
export function MobileSessionHeader({
  controller,
  homeChatId,
  summaries,
  sidebar,
  connectionIssue
}: {
  controller: MobileSessionController
  homeChatId: string | null
  summaries: MobileSessionTabSummaryChannel
  sidebar: MobileSessionSidebar
  /** Something is wrong with the connection, so the subtitle says what instead of the workspace. */
  connectionIssue: boolean
}) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  // An older phone app has no menu drawer, so its chats keep Back.
  const menuDrawer = useMenuDrawerGrant()
  const {
    hostId,
    forceReconnectHost,
    worktreeName,
    setShowHeaderMoreActions,
    requestLeaveSession,
    requestOpenMenu,
    requestLeave,
    showConnectionRetry,
    terminalSummary,
    routeBot,
    botStatus,
    itemsOnPhone,
    terminalResume,
    connState,
    statusDot,
    activeSessionTabId,
    openSessionTabActionSheetAfterKeyboardDismiss,
    standalone
  } = controller
  // Opened from a computer's page, which is stacked under the chat: Back returns to it, and the menu
  // stays beside it. Home's chats stand alone.
  const showBack = !menuDrawer || !standalone
  // A switched-back terminal shows its last screen at once; only a slow catch-up shows the refresh line.
  const catchingUp = useSyncExternalStore(terminalResume.subscribe, terminalResume.anyCatchingUp)
  // While offline the header already says so; a resume queued for the reconnect isn't a refresh.
  const showRefreshLine = useRefreshHint(catchingUp && connState === 'connected')
  const moreRef = useRef<HostInstance>(null)
  const topChrome = useTopChromeSpace()
  // Why: the first tap must reach the bar with the keyboard open instead of only dismissing it (#5106).
  const keepsKeyboard = useKeyboardPersistingTaps('handled')
  // A pick in the bots panel can close this chat, so its drafts and dictation settle first.
  const openBots = () => requestLeave(() => controller.router.push(MENU_BOTS_PANEL_HREF))
  // The clock only re-reads agent states; with no tabs there is nothing to age.
  const now = useNow(60_000, controller.visibleTabs.length > 0)
  const tabs = useMobileSessionTabSummaries(controller, homeChatId, now)
  usePublishTabSummaries(summaries, tabs)
  const active = tabs.find((row) => row.tab.id === activeSessionTabId)
  // A bot's Items live in the sidebar; what needs you there rings on the tab count too.
  const alsoNeedYou = itemsOnPhone && routeBot ? routeBot.needsYou : 0
  const tabCount = sessionTabCount(tabs, activeSessionTabId, alsoNeedYou)
  // Where ⋯ sits in the side column, for its menu to drop from there.
  const [railAnchor, setRailAnchor] = useState<BridgeHeaderRailAnchor | null>(null)
  const railPress = (button: BridgeHeaderRailButton, anchor?: BridgeHeaderRailAnchor) => {
    if (button === 'back') {
      requestLeaveSession()
    } else if (button === 'menu') {
      requestOpenMenu()
    } else if (button === 'more') {
      setRailAnchor(anchor ?? null)
      setShowHeaderMoreActions(true)
    } else if (button === 'newChat') {
      requestLeave(rail.startNewChat, true)
    } else if (button === 'bots') {
      openBots()
    } else {
      sidebar.toggle()
    }
  }
  // On a closed iPhone Duo the shell draws the buttons down the side status column; the bar keeps the title.
  const rail = useSessionHeaderRail(
    {
      back: showBack,
      menu: menuDrawer,
      tabCount: tabCount.count,
      needYou: tabCount.needYou,
      sidebarOpen: sidebar.open,
      // The bots panel is the menu drawer's, so it shows where the drawer does.
      bots: menuDrawer
    },
    railPress
  )
  const inRail = rail.drawn
  // On the web a drag's release also clicks the bar control it ended over; that click is the drag's.
  const press = (action: () => void) => () => {
    if (!sidebar.tapIsDragEnd()) {
      action()
    }
  }
  const workspace = routeBot
    ? routeBot.bot.name
    : worktreeName || t('session.header.terminalTitle', 'Terminal')
  // A bot's place line says how it's doing (Paused, Working…), as its header always has.
  const place = routeBot && botStatus ? `${routeBot.bot.name} · ${botStatus.line}` : workspace
  // The main menu first, as on every screen; beside a docked pane, Back moves into ⋯ so the bar
  // keeps two buttons.
  const backInBar = showBack && !sidebar.docked
  const leading = (
    <>
      {menuDrawer && !(sidebar.docked && sidebar.open) ? (
        <NavBarButton
          accessibilityLabel={t('session.header.openMenu', 'Open menu')}
          icon={PanelLeft}
          // The menu slides over this chat, which stays open under it.
          onPress={press(requestOpenMenu)}
        />
      ) : null}
      {backInBar ? (
        <NavBarButton
          accessibilityLabel={t('session.header.backToWorktrees', 'Back to worktrees')}
          icon={ChevronLeft}
          onPress={press(requestLeaveSession)}
        />
      ) : null}
      {sidebar.docked ? (
        // Two panes: this shows or hides the workspace pane, which holds the menu while it shows.
        <NavBarButton
          accessibilityLabel={
            sidebar.open
              ? t('session.header.hideSidebar', 'Hide sidebar')
              : t('session.header.showSidebar', 'Show sidebar')
          }
          icon={sidebar.open ? PanelLeftClose : PanelLeftOpen}
          onPress={press(sidebar.toggle)}
        />
      ) : null}
    </>
  )
  // The tab is the title; with none open, the workspace is.
  const title = active ? (
    <MobileSessionTitleBlock
      title={active.title}
      forked={isForkedChatTab(active.tab)}
      leading={<MobileSessionTabMark row={active} size={16} />}
      subtitle={connectionIssue ? terminalSummary : place}
      status={connectionIssue ? statusDot : null}
      accessibilityLabel={
        isForkedChatTab(active.tab) ? mobileForkAccessibleName(active.title, t) : active.title
      }
      onPress={press(() => openSessionTabActionSheetAfterKeyboardDismiss(active.tab))}
      showConnectionRetry={showConnectionRetry}
      onRetry={retry}
    />
  ) : (
    <MobileSessionTitleBlock
      title={workspace}
      leading={routeBot ? <MobileBotAvatar avatar={routeBot.avatar} size={18} /> : undefined}
      subtitle={routeBot && botStatus && !connectionIssue ? botStatus.line : terminalSummary}
      status={connectionIssue ? statusDot : null}
      accessibilityLabel={workspace}
      showConnectionRetry={showConnectionRetry}
      onRetry={retry}
    />
  )
  function retry() {
    if (hostId && forceReconnectHost) {
      void forceReconnectHost(hostId)
    }
  }
  const trailing = inRail ? (
    // ⋯'s menu drops from the bar's corner beside the column, where its button is.
    <View ref={moreRef} style={barStyles.moreAnchor} />
  ) : (
    <>
      <NavBarButton
        ref={moreRef}
        accessibilityLabel={t('session.header.moreActions', 'More session actions')}
        icon={MoreHorizontal}
        onPress={press(() => setShowHeaderMoreActions(true))}
      />
      {/* The docked pane lists the tabs itself; the leading toggle brings it back. */}
      {sidebar.docked && sidebar.open ? null : (
        <MobileSessionTabsButton
          tabs={tabs}
          activeTabId={activeSessionTabId}
          alsoNeedYou={alsoNeedYou}
          active={false}
          onPress={press(sidebar.toggle)}
        />
      )}
    </>
  )
  return (
    <View ref={topChrome.ref} onLayout={topChrome.onLayout}>
      {/* Dragging the bar left opens the sidebar; nothing else in it moves sideways. */}
      <GestureDetector gesture={sidebar.barDrag} touchAction="pan-y">
        <View ref={keepsKeyboard}>
          <SafeAreaView
            style={[
              // Every tab is one ground from the top: the header sits on the canvas, with no line under it.
              styles.sessionChrome,
              topChrome.space && {
                paddingLeft: topChrome.space.left,
                paddingRight: topChrome.space.right,
                paddingTop: topChrome.space.top,
                minHeight: topChrome.space.minHeight
              }
            ]}
            edges={topChrome.space ? [] : ['top']}
          >
            <NavBar
              // The chat hands its buttons to the side column itself, with its tab count.
              rail={false}
              leading={inRail ? undefined : leading}
              center={title}
              trailing={trailing}
              style={barStyles.inChrome}
            />
            {showRefreshLine ? <NavBarRefreshLine /> : null}
          </SafeAreaView>
        </View>
      </GestureDetector>
      <MobileSessionHeaderMoreMenu
        controller={controller}
        anchorRef={moreRef}
        anchorRect={inRail ? railAnchor : null}
        // A bar has no room for a third button, so ⋯ holds Bots; the side column has its own.
        onOpenBots={menuDrawer && !inRail ? openBots : undefined}
        onBack={showBack && !backInBar ? requestLeaveSession : undefined}
      />
    </View>
  )
}

const barStyles = StyleSheet.create({
  // The session chrome already draws the background.
  inChrome: {
    backgroundColor: 'transparent',
    borderBottomWidth: 0
  },
  moreAnchor: { width: 1, height: NAV_BAR_BUTTON_SIZE, marginLeft: 'auto' }
})
