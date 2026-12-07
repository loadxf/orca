import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Alert, BackHandler, StyleSheet, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useHasSideRail } from '../layout/side-rail'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useSoftKeyboard } from '../platform/keyboard/keyboard-occlusion'
import { useMobileDictationClearance } from '../dictation/mobile-dictation-host-context'
import { useAgentListRowActions } from '../agents/use-agent-list-row-actions'
import { useOpenMobileAutomations } from '../automations/use-open-mobile-automations'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { loadHostCatalog } from '../host-catalog/host-store'
import type { HostCatalogEntry } from '../host-catalog/host-profile'
import { newWorkspaceOverlayHref } from '../new-workspace/new-workspace-overlay-route'
import { handOffPastedPairingCode } from '../pairing/pasted-pairing-code'
import { useMobileHomeData } from './use-mobile-home-data'
import { useHomeSparePage } from './use-home-spare-page'
import { HomeNewBotSheet } from './bots/HomeNewBotSheet'
import { homeNewBotComputers } from './bots/home-bot-rows'
import { useHomeBotOpen } from './bots/use-home-bot-open'
import { useHomeBotOptions } from './bots/use-home-bot-options'
import { MobileHomeFab } from './pages/MobileHomeFab'
import { publishHomeUsageFacts } from './usage/home-usage-facts'
import { MobileHomeMenu, menuSearchable } from './menu/MobileHomeMenu'
import { MobileHomeMenuBar, type MenuBarActions } from './menu/MobileHomeMenuBar'
import { usePublishedMenuRail } from './menu/MobileHomeMenuRail'
import { NavBarRailContext } from '../components/nav-bar/nav-bar-rail-context'
import { useHomeMenuSearch } from './menu/use-home-menu-search'
import { useHomeTasksOpen } from './menu/use-home-tasks-open'
import { MobileHomeMenuPage, type HomeMenuPage } from './menu/MobileHomeMenuPage'
import { MobileHomeMenuPageContent } from './menu/MobileHomeMenuPageContent'
import { useHomePanes } from './menu/home-panes'
import { MobileNewChatPanel } from './new-chat/MobileNewChatPanel'
import { readLastChat, useLastChat } from './menu/last-chat-store'
import { publishHomeMenuData, takeHomeMenuIntent } from './menu/home-menu-bridge'
import { SHEET_DISMISS_MS } from '../components/motion/sheet-motion-values'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import { useNewChat } from './new-chat/use-new-chat'
import { useHomeHostActions } from './use-home-host-actions'

export function MobileHomeScreen() {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const data = useMobileHomeData()
  useHomeSparePage(data.hostCatalogLoaded ? data.sortedHosts.map((host) => host.id) : [])
  const { sortedHosts, connectedHosts, hostStates, hostLastConnected, stats } = data
  useEffect(
    () =>
      publishHomeUsageFacts({
        hosts: sortedHosts,
        connectedHosts,
        hostStates,
        hostLastConnected,
        stats
      }),
    [sortedHosts, connectedHosts, hostStates, hostLastConnected, stats]
  )
  useEffect(() => publishHomeMenuData(data), [data])
  useEffect(() => () => publishHomeMenuData(null), [])
  const insets = useSafeAreaInsets()
  const hostActions = useHomeHostActions(data)
  const { openHostActions } = hostActions
  const openMobileAutomations = useOpenMobileAutomations()
  // The page open over the menu; null shows the menu.
  const [page, setPage] = useState<HomeMenuPage | null>(null)
  // Side by side on an open foldable or a wide screen, where a page always shows beside the menu.
  const panes = useHomePanes()
  // Beside the menu, Needs me shows once Home's lists have loaded, so it never flashes empty first.
  const shownPage = page ?? (panes && data.homeListsReady ? 'needs-me' : null)
  // A closed iPhone Duo lays bars out down its side status column; open, the menu keeps them.
  const inRail = useHasSideRail() && panes === null
  const search = useHomeMenuSearch()
  const [automationsHostId, setAutomationsHostId] = useState<string | null>(null)
  const [newBotOpen, setNewBotOpen] = useState(false)
  const [menuBarHeight, setMenuBarHeight] = useState(0)
  const [agentsBarHeight, setAgentsBarHeight] = useState(0)
  const [botsBarHeight, setBotsBarHeight] = useState(0)
  const [focused, setFocused] = useState(true)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, [])
  )
  // What Home's bottom chrome covers: the menu's bar, or the open page's search bar.
  const bottomCovered =
    shownPage === null
      ? inRail
        ? 0
        : menuBarHeight
      : shownPage === 'projects'
        ? agentsBarHeight
        : shownPage === 'bots'
          ? botsBarHeight
          : 0
  // The pill floats over whatever screen is on top, so only a focused Home asks it to clear Home's bars.
  useMobileDictationClearance(focused ? bottomCovered : 0)
  // The menu's bot options, from its search, a bot's chat in Recents, or the drawer over a chat.
  const botOptions = useHomeBotOptions()
  const agentActions = useAgentListRowActions(
    bottomCovered,
    data.sortedHosts,
    data.applyAgentActivity,
    { botOptionsOf: (chat) => botOptions.ofChat(data.bots.rows, chat) }
  )

  const backToMenu = useCallback(() => setPage(null), [])
  const newChat = useNewChat(data)
  const { hide: hideNewChat } = newChat
  // Beside a page the menu still shows, so its New chat still can.
  const choosing = newChat.open && (page === null || panes !== null)
  // Leaving a chat, by its menu button or Back, lands on the menu, not the page it was opened from.
  const chatSeenAt = useRef(0)
  useFocusEffect(
    useCallback(() => {
      const shownAt = readLastChat()?.shownAt ?? 0
      if (shownAt > chatSeenAt.current) {
        chatSeenAt.current = shownAt
        setPage(null)
        hideNewChat()
      }
    }, [hideNewChat])
  )

  // Android Back closes New chat's choices, or a page back to the menu, before it leaves the app.
  // Beside the menu, Needs me is where Home rests, so Back from it leaves the app.
  const atRest = page === null || (panes !== null && page === 'needs-me')
  useFocusEffect(
    useCallback(() => {
      if (atRest && !choosing) {
        return undefined
      }
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (choosing) {
          hideNewChat()
        } else {
          setPage(null)
        }
        return true
      })
      return () => subscription.remove()
    }, [atRest, choosing, hideNewChat])
  )
  // Search ends as Home loses focus, so its Back handler never takes another screen's Back.
  const { close: closeSearch } = search
  useFocusEffect(useCallback(() => closeSearch, [closeSearch]))

  // Stable handlers keep the memoized desktop rows from redrawing on every Home update.
  const { router, setHostCatalog } = data

  const openHost = useCallback(
    (host: HostCatalogEntry) => {
      if (host.credentialStatus === 'missing') {
        router.push('/pair-scan')
      } else if (host.credentialStatus === 'temporarily-unavailable') {
        void loadHostCatalog()
          .then(setHostCatalog)
          .catch(() =>
            Alert.alert(
              t('home.screen.pairingCheckFailed', 'Could not check pairing'),
              t('home.screen.tryAgain', 'Please try again.')
            )
          )
      } else {
        router.push(`/h/${host.id}`)
      }
    },
    [router, setHostCatalog, t]
  )

  const tasks = useHomeTasksOpen(data.connectedHosts)

  const pairDesktop = useCallback(() => router.push('/pair-scan'), [router])
  const pastePairingCode = useCallback(
    (code: string) => {
      handOffPastedPairingCode(code)
      router.push('/pair-scan')
    },
    [router]
  )
  const openSettings = useCallback(() => router.push('/settings'), [router])
  // The chat the app showed last: the menu's sidebar button goes back to it, as the chat's came here.
  const lastChat = useLastChat()
  const openMobileSession = useOpenMobileSession()
  // Not once its computer is unpaired: the chat it names is gone with it.
  const lastChatPaired =
    lastChat !== null && data.hostCatalog.some((host) => host.id === lastChat.params.hostId)
  const backToChat = useMemo(
    () =>
      lastChat && lastChatPaired
        ? {
            accessibilityLabel: lastChat.params.name
              ? t('home.menu.backToNamedChat', 'Back to {{chat}}', { chat: lastChat.params.name })
              : t('home.menu.backToChat', 'Back to the last chat'),
            onPress: () => openMobileSession(lastChat.params)
          }
        : null,
    [lastChat, lastChatPaired, openMobileSession, t]
  )
  const openBot = useHomeBotOpen(data, page)
  const { bots, allClients } = data
  // + shows only when a connected computer takes a new bot; the Bots page's lines say why not.
  const canCreateBot = useMemo(
    () => homeNewBotComputers(bots, t).some((computer) => computer.refusal === undefined),
    [bots, t]
  )
  const openNewBot = useCallback(() => setNewBotOpen(true), [])
  const clientOf = useCallback(
    (pairedHostId: string) =>
      allClients.find((entry) => entry.hostId === pairedHostId)?.client ?? null,
    [allClients]
  )

  const automationsHostConnected =
    automationsHostId != null && data.hostStates[automationsHostId] === 'connected'
  const newWorkspace = () =>
    data.router.push(newWorkspaceOverlayHref(data.connectedHosts.map((host) => host.id)))
  // Scheduled's +: a new automation on the connected computer it shows.
  const fab =
    shownPage === 'scheduled' && automationsHostId && automationsHostConnected
      ? {
          label: t('home.automationsTab.newAutomation', 'New automation'),
          onPress: () => openMobileAutomations(automationsHostId, { create: true })
        }
      : null
  // Pages have no bar under them: their lists clear the home indicator, and the floating + when it shows.
  const pageBottom = insets.bottom + (fab ? FAB_CLEARANCE : 0)

  const canChat = data.hostCatalog.length > 0
  const { show: showChoices, start: startChat, starting } = newChat
  const canStart = newChat.picked !== undefined
  const searchable = menuSearchable(data) && !search.searching
  const barActions = useMemo(
    (): MenuBarActions => ({
      onOpenSettings: openSettings,
      // A paired computer is what a chat starts on; with none, the menu offers pairing.
      onNewChat: canChat ? showChoices : undefined,
      choosing: choosing
        ? { canStart, starting, onStart: () => void startChat(), onCancel: hideNewChat }
        : null
    }),
    [openSettings, canChat, showChoices, choosing, canStart, starting, startChat, hideNewChat]
  )
  // The menu has no title bar: its sidebar and Search buttons are in its bar or the side column.
  const menuActions = useMemo(
    () => ({ ...barActions, panel: backToChat, onSearch: searchable ? search.open : undefined }),
    [barActions, backToChat, searchable, search.open]
  )
  // A page over the menu lays its own bar down the column, ending in New chat, which opens the menu's.
  const pageInRail = focused && inRail && page !== null
  // A page's main menu button goes back to the menu; beside the menu (two panes) it needs none.
  const pageRail = useMemo(
    () => ({
      menu: panes ? null : backToMenu,
      onNewChat:
        pageInRail && canChat
          ? () => {
              setPage(null)
              showChoices()
            }
          : undefined
    }),
    [panes, backToMenu, pageInRail, canChat, showChoices]
  )
  usePublishedMenuRail(focused && inRail && page === null, menuActions)

  // What was picked in the menu drawer over a chat, which brought the app back here to do it.
  const { show: showNewChat } = newChat
  const openChat = agentActions.handlers.onOpen
  const onePane = panes === null
  const optionsTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Leaving Home, or unmounting it, drops a sheet still waiting for the drawer to go.
  useFocusEffect(useCallback(() => () => clearTimeout(optionsTimer.current), []))
  useFocusEffect(
    useCallback(() => {
      const intent = takeHomeMenuIntent()
      if (intent?.kind === 'page') {
        setPage(intent.page)
      } else if (intent?.kind === 'chat') {
        openChat(intent.row)
      } else if (intent?.kind === 'session') {
        openMobileSession(intent.params)
      } else if (intent?.kind === 'tasks') {
        optionsTimer.current = setTimeout(() => tasks.open?.(), SHEET_DISMISS_MS)
      } else if (intent?.kind === 'bot') {
        openBot(intent.row)
      } else if (intent?.kind === 'new-chat') {
        // One pane shows the choices only over the menu, so a page left open under the chat closes.
        if (onePane) {
          setPage(null)
        }
        showNewChat()
      }
    }, [openChat, openMobileSession, tasks.open, openBot, showNewChat, onePane])
  )

  return (
    // Agent rows swipe; no gesture root sits above Home.
    <GestureHandlerRootView style={styles.fill}>
      {/* Each pane keeps clear of the top itself, so the menu's header can share an iPhone Duo's strip. */}
      <View style={styles.container}>
        <View style={[styles.fill, panes && styles.panes]}>
          <View
            style={panes ? { width: panes.menuWidth } : styles.fill}
            // A page over the menu is the screen; the menu under it is hidden from screen readers.
            accessibilityElementsHidden={page !== null && !panes}
            importantForAccessibility={page === null || panes ? 'auto' : 'no-hide-descendants'}
          >
            <View style={styles.fill}>
              <View
                style={styles.fill}
                // While New chat's choices show, they and the bar under them are what a screen reader reads.
                accessibilityElementsHidden={choosing}
                importantForAccessibility={choosing ? 'no-hide-descendants' : 'auto'}
              >
                <MobileHomeMenu
                  data={data}
                  // The bar under the list clears the home indicator, unless it is in the side column.
                  bottomInset={inRail ? insets.bottom : 0}
                  topInset={insets.top}
                  search={search}
                  selectedPage={panes ? shownPage : null}
                  onOpenPage={setPage}
                  onOpenTasks={tasks.open}
                  onOpenChat={agentActions.handlers.onOpen}
                  onChatOptions={agentActions.handlers.onLongPress}
                  onOpenBot={openBot}
                  onBotOptions={botOptions.open}
                  onPairDesktop={pairDesktop}
                  onPastePairingCode={pastePairingCode}
                />
              </View>
              {choosing ? (
                <MobileNewChatPanel
                  chat={newChat}
                  bottomInset={inRail ? insets.bottom : 0}
                  nameComputers={data.sortedHosts.length > 1}
                  onNewProject={
                    data.connectedHosts.length > 0
                      ? () => {
                          hideNewChat()
                          newWorkspace()
                        }
                      : undefined
                  }
                />
              ) : null}
            </View>
            {inRail ? null : (
              <HomeMenuBarUnderKeyboard focused={focused && (page === null || panes !== null)}>
                <MobileHomeMenuBar
                  {...menuActions}
                  bottomInset={insets.bottom}
                  onHeightChange={setMenuBarHeight}
                />
              </HomeMenuBarUnderKeyboard>
            )}
          </View>
          {/* The fold's own width, so neither pane runs across the crease. */}
          {panes && panes.gap > 0 ? <View style={{ width: panes.gap }} /> : null}
          {shownPage ? (
            <View
              style={
                panes
                  ? [styles.pagePane, panes.gap === 0 && styles.pageDivider]
                  : // Over the whole menu, as a pushed screen is.
                    StyleSheet.absoluteFill
              }
            >
              <NavBarRailContext value={pageRail}>
                <MobileHomeMenuPage
                  key={shownPage}
                  topInset={insets.top}
                  onBack={panes ? undefined : backToMenu}
                >
                  <MobileHomeMenuPageContent
                    page={shownPage}
                    data={data}
                    agentHandlers={agentActions.handlers}
                    bottomInset={insets.bottom}
                    pageBottom={pageBottom}
                    // Beside the menu a page has nothing to go back to.
                    onBack={panes ? undefined : backToMenu}
                    onOpenBot={openBot}
                    onNewBot={canCreateBot ? openNewBot : undefined}
                    onNewWorkspace={data.connectedHosts.length > 0 ? newWorkspace : undefined}
                    onOpenAutomations={openMobileAutomations}
                    onAutomationsHostChange={setAutomationsHostId}
                    onBotsBarHeightChange={setBotsBarHeight}
                    onProjectsBarHeightChange={setAgentsBarHeight}
                    onOpenHost={openHost}
                    onOpenHostActions={openHostActions}
                    onPairDesktop={pairDesktop}
                  />
                </MobileHomeMenuPage>
              </NavBarRailContext>
            </View>
          ) : null}
        </View>
        <MobileHomeFab
          visible={fab != null}
          accessibilityLabel={fab?.label ?? ''}
          bottom={insets.bottom + spacing.lg}
          onPress={() => fab?.onPress()}
        />
        {agentActions.sheet}
        {tasks.picker}
        {botOptions.sheet}
        {hostActions.overlays}
        <HomeNewBotSheet
          visible={newBotOpen}
          bots={bots}
          clientOf={clientOf}
          onClose={() => setNewBotOpen(false)}
        />
      </View>
    </GestureHandlerRootView>
  )
}

// The keyboard covers the menu's bar while the search is typed into, so the bar steps out of its way.
function HomeMenuBarUnderKeyboard(props: { focused: boolean; children: ReactNode }) {
  const styles = useThemedStyles(stylesSheet)
  const keyboardUp = useSoftKeyboard().visible
  // A keyboard above Home leaves it be.
  return <View style={props.focused && keyboardUp && styles.hidden}>{props.children}</View>
}

// The floating button's height plus its gap above the list's end.
const FAB_CLEARANCE = 56 + spacing.lg

const stylesSheet = themedStyleSheet((colors) => ({
  // Settings' grouped grey, so Home's white groups read in light.
  container: { flex: 1, backgroundColor: colors.groupedPage },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  panes: { flexDirection: 'row' },
  pagePane: { flex: 1, overflow: 'hidden' },
  // With no fold between them, a hairline parts the menu from the page.
  pageDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.separator }
}))
