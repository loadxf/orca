import { useRouter } from 'expo-router'
import { useCallback, useEffect, useRef } from 'react'
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { bottomDrawerStylesSheet } from '../../components/bottom-drawer/bottom-drawer-styles'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useWindowSafeAreaInsets } from '../../layout/side-safe-area'
import { useFoldSplit } from '../../layout/use-fold-split'
import { handOffPastedPairingCode } from '../../pairing/pasted-pairing-code'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { HOME_EASE_OUT } from '../home-motion'
import {
  requestHomeMenuIntent,
  useHomeMenuData,
  useKeepHomeReading,
  type HomeMenuIntent
} from './home-menu-bridge'
import { MobileHomeMenu } from './MobileHomeMenu'
import { MobileHomeMenuBar } from './MobileHomeMenuBar'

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
 * The menu slid over a chat: the same menu Home shows, with Home's data. Its sidebar button, a swipe
 * left, a tap on the dimmed chat, or Back closes it onto the chat, still open beneath. Anything picked
 * in it is Home's to carry out, so the drawer hands the pick to Home and takes the app back there.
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
  const usableWidth = width - insets.left - insets.right
  // On an open book-posture foldable the drawer ends at the fold, so the menu never runs across it.
  const drawerWidth =
    insets.left +
    (fold?.axis === 'vertical' && fold.start >= DRAWER_MIN_FOLD_WIDTH
      ? fold.start
      : Math.min(Math.round(usableWidth * DRAWER_SHARE), DRAWER_MAX_WIDTH))
  const data = useHomeMenuData()
  useKeepHomeReading()
  const shown = useSharedValue(0)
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

  if (!data) {
    return null
  }
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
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
            style={[
              styles.drawer,
              { width: drawerWidth, paddingTop: insets.top, paddingLeft: insets.left },
              drawerStyle
            ]}
          >
            <View style={styles.fill}>
              <MobileHomeMenu
                data={data}
                bottomInset={0}
                panel={{
                  accessibilityLabel: t('home.menu.closeMenu', 'Close menu'),
                  onPress: close
                }}
                onOpenPage={(page) => carryOut({ kind: 'page', page })}
                onOpenChat={(row) => carryOut({ kind: 'chat', row })}
                onOpenBot={(row) => carryOut({ kind: 'bot', row })}
                onPairDesktop={() => router.replace('/pair-scan')}
                onPastePairingCode={(code) => {
                  handOffPastedPairingCode(code)
                  router.replace('/pair-scan')
                }}
              />
            </View>
            <MobileHomeMenuBar
              bottomInset={insets.bottom}
              // Settings opens over the chat in the drawer's place, so Back returns to the chat.
              onOpenSettings={() => router.replace('/settings')}
              onNewChat={() => carryOut({ kind: 'new-chat' })}
              onHeightChange={noHeight}
            />
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  )
}

const noHeight = () => {}

const stylesSheet = themedStyleSheet((colors) => ({
  root: { flex: 1 },
  fill: { flex: 1 },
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
