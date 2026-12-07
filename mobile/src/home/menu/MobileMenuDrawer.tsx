import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { bottomDrawerStylesSheet } from '../../components/bottom-drawer/bottom-drawer-styles'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useHasSideRail, useSideRailStrip } from '../../layout/side-rail'
import { useWindowSafeAreaInsets } from '../../layout/side-safe-area'
import { useFoldSplit } from '../../layout/use-fold-split'
import { firstParam } from '../../navigation/route-param-reader'
import { handOffPastedPairingCode } from '../../pairing/pasted-pairing-code'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { HOME_EASE_OUT } from '../home-motion'
import { useHomePanes } from './home-panes'
import {
  requestHomeMenuIntent,
  useHomeMenuData,
  useKeepHomeReading,
  type HomeMenuIntent
} from './home-menu-bridge'
import { MobileHomeMenu, menuSearchable } from './MobileHomeMenu'
import { MobileHomeMenuBar } from './MobileHomeMenuBar'
import { MobileHomeMenuRail } from './MobileHomeMenuRail'
import { MobileMenuBotsPanel } from './MobileMenuBotsPanel'
import { MENU_BOTS_PANEL } from './menu-drawer-panel'
import { useHomeMenuSearch } from './use-home-menu-search'
import { useMenuDrawerOptionSheets } from './use-menu-drawer-option-sheets'

const OPEN_MS = 280
const CLOSE_MS = 220
// The chat stays in sight beside the drawer, as in the Claude app.
const DRAWER_SHARE = 0.86
const DRAWER_MAX_WIDTH = 420
// A fold leaving less than this before it is too narrow for the menu; the drawer then sizes as on a phone.
const DRAWER_MIN_FOLD_WIDTH = 300
// A swipe this far left, or this fast, closes the drawer; a shorter one springs it back.
const SWIPE_CLOSE_SHARE = 0.3
const SWIPE_CLOSE_VELOCITY = 600

/**
 * The menu slid over a chat: the same menu Home shows, with Home's data, or only its bots (a chat's
 * Bots button). Its sidebar button, a swipe left, a tap on the dimmed chat, or Back closes it onto
 * the chat, still open beneath. Anything picked in it is Home's to carry out, so the drawer hands
 * the pick to Home and takes the app back there.
 * It draws in a modal window, so a screen reader stays in it and the dimming covers the status bar.
 */
export function MobileMenuDrawer() {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const sheet = useThemedStyles(bottomDrawerStylesSheet)
  const router = useRouter()
  // A modal is its own window, outside the side padding every screen gets: a side status column
  // (the iPhone Duo's) or a cutout is this window's to keep clear of.
  const insets = useWindowSafeAreaInsets()
  const reduceMotion = useReduceMotion()
  const { width } = useWindowDimensions()
  const fold = useFoldSplit()
  // A closed iPhone Duo's bars go down its side status column, and the menu fills the screen beside
  // it, as Claude's does; open, the drawer leaves the chat in sight.
  const hasRail = useHasSideRail()
  const inRail = useHomePanes() === null && hasRail
  const strip = useSideRailStrip()
  // The strip goes while the keyboard covers it; the column it was in stays.
  const railSide = strip?.side ?? (insets.right >= insets.left ? 'right' : 'left')
  const search = useHomeMenuSearch()
  const botsPanel =
    firstParam(useLocalSearchParams<{ panel?: string | string[] }>().panel) === MENU_BOTS_PANEL
  const usableWidth = width - insets.left - insets.right
  // On a partly folded book-posture foldable the drawer ends at the fold, never running across it.
  const drawerWidth =
    insets.left +
    (inRail
      ? usableWidth
      : fold?.axis === 'vertical' && fold.start >= DRAWER_MIN_FOLD_WIDTH
        ? fold.start
        : Math.min(Math.round(usableWidth * DRAWER_SHARE), DRAWER_MAX_WIDTH))
  const data = useHomeMenuData()
  useKeepHomeReading()
  const shown = useSharedValue(0)
  // A screen pushed over the drawer (a notification's chat) shows above it: its modal window hides
  // until the drawer is on top again, so Back and a close never pop that screen instead.
  const [onTop, setOnTop] = useState(true)
  useFocusEffect(
    useCallback(() => {
      setOnTop(true)
      return () => setOnTop(false)
    }, [])
  )
  // Set once the drawer is leaving, by a close or a pick, so the other can't follow it.
  const leaving = useRef(false)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    shown.set(withTiming(1, { duration: reduceMotion ? 0 : OPEN_MS, easing: HOME_EASE_OUT }))
  }, [shown, reduceMotion])
  useEffect(
    () => () => {
      if (leaveTimer.current) {
        clearTimeout(leaveTimer.current)
      }
    },
    []
  )
  // Home lends the drawer its data; without Home under the chat, the app opens Home instead.
  useEffect(() => {
    if (!data) {
      router.replace('/')
    }
  }, [data, router])

  const close = useCallback(() => {
    if (leaving.current) {
      return
    }
    leaving.current = true
    const duration = reduceMotion ? 0 : CLOSE_MS
    shown.set(withTiming(0, { duration }))
    // The slide finishes before the screen goes, so the chat is not uncovered mid-way.
    leaveTimer.current = setTimeout(() => router.back(), duration)
  }, [router, shown, reduceMotion])

  const carryOut = (intent: HomeMenuIntent) => {
    if (leaving.current) {
      return
    }
    leaving.current = true
    requestHomeMenuIntent(intent)
    router.dismissTo('/')
  }

  // Long-press options show over the chat; only a chat they open leaves it.
  const options = useMenuDrawerOptionSheets(data, (params) => carryOut({ kind: 'session', params }))

  const swipe = Gesture.Pan()
    .runOnJS(true)
    // Sideways only, so the menu's list still scrolls.
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((event) => {
      shown.set(Math.max(0, Math.min(1, 1 + event.translationX / drawerWidth)))
    })
    .onEnd((event) => {
      if (
        event.translationX < -drawerWidth * SWIPE_CLOSE_SHARE ||
        event.velocityX < -SWIPE_CLOSE_VELOCITY
      ) {
        close()
      } else {
        shown.set(withTiming(1, { duration: reduceMotion ? 0 : CLOSE_MS, easing: HOME_EASE_OUT }))
      }
    })

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (shown.get() - 1) * drawerWidth }]
  }))
  const scrimStyle = useAnimatedStyle(() => ({ opacity: shown.get() }))
  const panel = { accessibilityLabel: t('home.menu.closeMenu', 'Close menu'), onPress: close }
  const barActions = {
    // Settings opens over the chat in the drawer's place, so Back returns to the chat.
    onOpenSettings: () => router.replace('/settings'),
    onNewChat: () => carryOut({ kind: 'new-chat' }),
    panel,
    onSearch:
      !botsPanel && data !== null && menuSearchable(data) && !search.searching
        ? search.open
        : undefined
  }

  if (!data) {
    return null
  }
  return (
    <Modal
      visible={onTop}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      // Back closes an open sheet, then the menu's search, as it does on Home, then the menu.
      onRequestClose={() => {
        if (options.back()) {
          return
        }
        if (search.searching) {
          search.close()
        } else {
          close()
        }
      }}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[sheet.backdrop, scrimStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel={t('home.menu.closeMenu', 'Close menu')}
            onPress={close}
          />
        </Animated.View>
        <GestureDetector gesture={swipe}>
          <Animated.View
            style={[styles.drawer, { width: drawerWidth, paddingLeft: insets.left }, drawerStyle]}
          >
            <View style={styles.fill}>
              {botsPanel ? (
                <MobileMenuBotsPanel
                  data={data}
                  topInset={insets.top}
                  bottomInset={inRail ? insets.bottom : 0}
                  onOpenBot={(row) => carryOut({ kind: 'bot', row })}
                  onBotOptions={options.onBotOptions}
                />
              ) : (
                <MobileHomeMenu
                  data={data}
                  bottomInset={inRail ? insets.bottom : 0}
                  topInset={insets.top}
                  search={search}
                  // Its screen opens under this window, so the drawer leaves it to Home.
                  appMoveBanner={false}
                  onOpenPage={(page) => carryOut({ kind: 'page', page })}
                  onOpenTasks={
                    data.connectedHosts.length > 0 ? () => carryOut({ kind: 'tasks' }) : undefined
                  }
                  onOpenChat={(row) => carryOut({ kind: 'chat', row })}
                  onChatOptions={options.onChatOptions}
                  onOpenBot={(row) => carryOut({ kind: 'bot', row })}
                  onBotOptions={options.onBotOptions}
                  onPairDesktop={() => router.replace('/pair-scan')}
                  onPastePairingCode={(code) => {
                    handOffPastedPairingCode(code)
                    router.replace('/pair-scan')
                  }}
                />
              )}
            </View>
            {inRail ? null : (
              <MobileHomeMenuBar
                {...barActions}
                bottomInset={insets.bottom}
                onHeightChange={noHeight}
              />
            )}
          </Animated.View>
        </GestureDetector>
        {inRail ? (
          // Over the chat's own column, whose buttons (a terminal's keys) would otherwise show through.
          <Animated.View
            style={[
              styles.column,
              railSide === 'right'
                ? { right: 0, width: insets.right }
                : { left: 0, width: insets.left },
              scrimStyle
            ]}
          >
            {strip ? (
              <View style={{ marginTop: strip.top, height: strip.height }}>
                <MobileHomeMenuRail {...barActions} />
              </View>
            ) : null}
          </Animated.View>
        ) : null}
        {/* Inside the drawer's window, so iOS presents them over it rather than beside it. */}
        {options.sheets}
      </GestureHandlerRootView>
    </Modal>
  )
}

const noHeight = () => {}

const stylesSheet = themedStyleSheet((colors) => ({
  root: { flex: 1 },
  fill: { flex: 1 },
  column: { position: 'absolute', top: 0, bottom: 0, backgroundColor: colors.bgBase },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.groupedPage,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.separator
  }
}))
