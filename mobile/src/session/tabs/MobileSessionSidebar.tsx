import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  Pressable,
  ScrollView,
  Text,
  View,
  type HostInstance,
  type ScrollViewInstance
} from 'react-native'
import { MotionView } from '../../components/motion/css-transition'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronLeft, PanelLeft, Plus } from 'lucide-react-native'
import { pressFeedbackStyle } from '../../components/controls/press-feedback'
import { StatusDot } from '../../components/feedback/StatusDot'
import { useNow } from '../../hooks/use-now'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { triggerSelection } from '../../platform/haptics/haptics'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { feedback, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileSessionController } from '../use-mobile-session-controller'
import type { MobileSessionChatPanelTarget } from '../mobile-session-item-target'
import {
  mobileChatChildWork,
  useMobileForkChatOpener
} from '../../fork-bots/mobile-fork-chat-context'
import type { MobileSessionTabSummary } from './mobile-session-tab-rows'
import { MobileSessionSidebarPlaces } from './MobileSessionSidebarPlaces'
import { MobileSessionSidebarTabs } from './MobileSessionSidebarTabs'
import {
  useTabSummaries,
  type MobileSessionTabSummaryChannel
} from './use-mobile-session-tab-summaries'
import { SidebarFade } from './MobileSessionSidebarFade'
import {
  useMobileSessionTabStopConfirm,
  type MobileSessionTabStop
} from './MobileSessionTabStopConfirm'
import type { MobileSessionSidebar as SidebarState } from './use-mobile-session-sidebar'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { useMenuDrawerGrant } from '../use-menu-drawer-grant'
import { useBackClaim } from '../../navigation/use-back-claim'
import { LazySessionPanelContent } from '../lazy-session-panel-content'
import { DockCloseAsBackContext } from '../dock-close-as-back'
import { NavBar, NavBarCompactContext } from '../../components/nav-bar/NavBar'
import {
  NavBarRailHookContext,
  useBarOwnButtons
} from '../../components/nav-bar/nav-bar-rail-context'
import type { ActivePanel } from '../session-panel-host'

const PILL_HEIGHT = 48

/** The sidebar's contents: the workspace, its places, and its tabs (its main chat, then what needs
 *  you). Docked beside the chat it also holds the app menu's button. A place (Source control, Files,
 *  Checks) opens here in place of the list, and its Back returns to the list; the chat stays open. */
export function MobileSessionSidebar({
  controller,
  sidebar,
  summaries,
  place,
  connectionIssue
}: {
  controller: MobileSessionController
  sidebar: SidebarState
  /** The top bar's tab summaries, read here rather than built twice. */
  summaries: MobileSessionTabSummaryChannel
  /** The branch or project, or what's wrong with the connection. */
  place: string
  connectionIssue: boolean
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const insets = useSafeAreaInsets()
  const tabs = useTabSummaries(summaries)
  // The sidebar's one clock: the Older fold reads it.
  const now = useNow(60_000)
  const menuDrawer = useMenuDrawerGrant()
  const {
    hostId,
    worktreeName,
    activeSessionTabId,
    switchSessionTab,
    handleCloseSessionTab,
    handleOpenNewTab,
    createTabBusy,
    connState,
    statusDot,
    requestOpenMenu,
    worktreeId
  } = controller
  const [openPanel, setOpenPanel] = useState<Exclude<ActivePanel, null> | null>(null)
  // Back (Android Back, the iOS edge swipe) returns from a place to the list before anything else.
  useBackClaim(
    openPanel
      ? () => {
          setOpenPanel(null)
          return true
        }
      : null
  )
  const stopConfirm = useMobileSessionTabStopConfirm(
    handleCloseSessionTab,
    tabs,
    activeSessionTabId
  )
  const pick = (tab: MobileSessionTabSummary['tab']) => {
    if (tab.id !== activeSessionTabId) {
      // The one tab switch that buzzes: the user picked it. Landing tabs, splits and links stay quiet.
      triggerSelection()
      switchSessionTab(tab)
    }
    if (!sidebar.docked) {
      sidebar.close()
    }
  }
  // Stable for the memoized tab list; each call runs this render's handlers.
  const latest = useRef({ pick, ask: stopConfirm.ask, close: handleCloseSessionTab })
  useEffect(() => {
    latest.current = { pick, ask: stopConfirm.ask, close: handleCloseSessionTab }
  })
  const onPick = useCallback((tab: MobileSessionTabSummary['tab']) => latest.current.pick(tab), [])
  // A tab's long-press Get status or Chat options: its chat runs it once it is in front.
  const { requestChatPanel } = controller
  const openForkChat = useMobileForkChatOpener(controller)
  const onChatPanel = useCallback(
    (tab: MobileSessionTabSummary['tab'], target: MobileSessionChatPanelTarget) => {
      latest.current.pick(tab)
      requestChatPanel(target)
    },
    [requestChatPanel]
  )
  const closeTab = useCallback<typeof handleCloseSessionTab>(
    (tab, closingTogether) => latest.current.close(tab, closingTogether),
    []
  )
  const onStopTabs = useCallback((stop: MobileSessionTabStop) => latest.current.ask(stop), [])
  const createDisabled = createTabBusy || connState !== 'connected'
  const pillBottom = insets.bottom + spacing.md
  const reduceMotion = useReduceMotion()
  // Opening on a long list shows the current tab: scrolled to a third of the way down, once.
  const scrollRef = useRef<ScrollViewInstance>(null)
  const contentRef = useRef<HostInstance>(null)
  const frame = useRef({ height: 0, top: 0, covered: 0 })
  frame.current.top = insets.top + spacing.md
  frame.current.covered = pillBottom + PILL_HEIGHT + spacing.lg
  const revealed = useRef(false)
  const revealCurrent = useCallback((row: HostInstance) => {
    if (revealed.current) {
      return
    }
    revealed.current = true
    // A frame later, so the folds above it have their heights.
    requestAnimationFrame(() => {
      const content = contentRef.current
      if (content === null) {
        return
      }
      row.measureLayout(content, (_x, y, _width, height) => {
        const { height: viewport, top, covered } = frame.current
        const rowTop = top + y
        if (viewport === 0 || rowTop + height <= viewport - covered) {
          return
        }
        scrollRef.current?.scrollTo({ y: Math.max(0, rowTop - viewport / 3), animated: false })
      })
    })
  }, [])
  if (openPanel) {
    return (
      <View style={[styles.placePanel, { paddingTop: insets.top }]}>
        {/* The chat keeps the side column and the menu; the panel's bar keeps its own buttons. */}
        <NavBarRailHookContext value={useBarOwnButtons}>
          <NavBarCompactContext value>
            <DockCloseAsBackContext value>
              {/* While its code loads, Back already leads to the list. A failed load is the page's
                  fault boundary's, which has the shell reload it. */}
              <Suspense
                fallback={
                  <NavBar
                    leading={
                      <NavBarButton
                        icon={ChevronLeft}
                        accessibilityLabel={t('common.back', 'Back')}
                        onPress={() => setOpenPanel(null)}
                      />
                    }
                  />
                }
              >
                <LazySessionPanelContent
                  activePanel={openPanel}
                  hostId={hostId}
                  worktreeId={worktreeId}
                  name={worktreeName || ''}
                  onRequestClose={() => setOpenPanel(null)}
                />
              </Suspense>
            </DockCloseAsBackContext>
          </NavBarCompactContext>
        </NavBarRailHookContext>
      </View>
    )
  }
  return (
    <View style={styles.panel}>
      <ScrollView
        ref={scrollRef}
        onLayout={(event) => {
          frame.current.height = event.nativeEvent.layout.height
        }}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.md,
            paddingBottom: pillBottom + PILL_HEIGHT + spacing.lg
          }
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View ref={contentRef}>
          {/* Beside the chat the app menu opens from here, as the Claude app's sidebar does. */}
          {sidebar.docked && menuDrawer ? (
            <View style={styles.topRow}>
              <NavBarButton
                accessibilityLabel={t('session.header.openMenu', 'Open menu')}
                icon={PanelLeft}
                onPress={requestOpenMenu}
              />
            </View>
          ) : null}
          <View style={styles.title}>
            <Text style={styles.titleText} numberOfLines={2} accessibilityRole="header">
              {worktreeName || t('session.header.terminalTitle', 'Terminal')}
            </Text>
            <View style={styles.placeRow}>
              {connectionIssue ? (
                <StatusDot state={statusDot.state} verdict={statusDot.verdict} />
              ) : null}
              <Text style={styles.placeText} numberOfLines={1}>
                {place}
              </Text>
            </View>
          </View>
          <MobileSessionSidebarPlaces
            controller={controller}
            sidebar={sidebar}
            onOpenPanel={setOpenPanel}
          />
          <MobileSessionSidebarTabs
            activeSessionTabId={activeSessionTabId}
            handleCloseSessionTab={closeTab}
            tabs={tabs}
            now={now}
            frozen={!sidebar.docked}
            onPick={onPick}
            onStopTabs={onStopTabs}
            onCurrentLayout={revealCurrent}
            homeChatId={controller.routeBot?.bot.chatSessionId ?? null}
            client={controller.client}
            onChatPanel={onChatPanel}
            openChat={openForkChat}
            activeChildWork={mobileChatChildWork(controller.nativeChatController)}
          />
        </View>
      </ScrollView>
      <SidebarFade height={pillBottom + PILL_HEIGHT + spacing.xl} />
      <Pressable
        style={[styles.pillAnchor, { bottom: pillBottom }]}
        disabled={createDisabled}
        onPress={() => {
          // The New tab sheet covers everything; the new tab opens onto the session, not the sidebar.
          if (!sidebar.docked) {
            sidebar.close()
          }
          handleOpenNewTab()
        }}
        accessibilityRole="button"
        accessibilityState={{ disabled: createDisabled }}
      >
        {({ pressed }) => (
          <MotionView
            style={[
              styles.pill,
              pressFeedbackStyle('surface', pressed, {
                fill: colors.translucentFill,
                reduceMotion
              }),
              createDisabled && styles.pillDisabled
            ]}
          >
            <Plus size={18} color={colors.onCreateActionFill} strokeWidth={2.4} />
            <Text style={styles.pillText}>{t('session.sheets.newTab', 'New tab')}</Text>
          </MotionView>
        )}
      </Pressable>
      {stopConfirm.confirm}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors, scheme) => ({
  // The panels' own ground, so the band over their bar matches it.
  placePanel: { flex: 1, backgroundColor: colors.bgBase },
  panel: {
    flex: 1,
    backgroundColor: scheme === 'dark' ? colors.bgPanel : colors.bgRaised
  },
  // Row fills run 8 pt in from the panel's left and 4 from its right, so marks sit 20 pt in.
  content: { paddingLeft: spacing.sm, paddingRight: spacing.xs },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    marginBottom: spacing.xs
  },
  // A drawer's title, not a page's: 18 pt, with the repository under it.
  title: { paddingLeft: spacing.md, paddingRight: spacing.sm, gap: spacing.xxs },
  titleText: { ...type.detailTitle, color: colors.textPrimary },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xsm, minWidth: 0 },
  placeText: { ...type.rowSubtitle, flexShrink: 1, color: colors.textSecondary },
  pillAnchor: { position: 'absolute', right: spacing.lg },
  // Home's create button, as a labelled pill: the app's one create colour.
  pill: {
    height: PILL_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.lgx,
    borderRadius: radii.pill,
    backgroundColor: colors.createActionFill,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6
  },
  pillDisabled: { opacity: feedback.disabledOpacity },
  pillText: { ...type.button, color: colors.onCreateActionFill }
}))
