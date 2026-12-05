import type { ReactNode } from 'react'
import { StyleSheet, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type EntryAnimationsValues,
  type ExitAnimationsValues
} from 'react-native-reanimated'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { HOME_EASE_OUT } from '../home-motion'

/** The pages the menu opens over itself. */
export type HomeMenuPage =
  | 'needs-me'
  | 'bots'
  | 'projects'
  | 'scheduled'
  | 'artifacts'
  | 'computers'
  | 'chats'

const PUSH_MS = 280
const POP_MS = 220
const FADE_MS = 160

// A pushed screen's slide, written out: the native bundle leaves Reanimated's transition presets out.
function pushIn(values: EntryAnimationsValues) {
  'worklet'
  return {
    initialValues: { transform: [{ translateX: values.targetWidth }] },
    animations: {
      transform: [{ translateX: withTiming(0, { duration: PUSH_MS, easing: HOME_EASE_OUT }) }]
    }
  }
}

function popOut(values: ExitAnimationsValues) {
  'worklet'
  return {
    initialValues: { transform: [{ translateX: 0 }] },
    animations: {
      transform: [
        {
          translateX: withTiming(values.currentWidth, { duration: POP_MS, easing: HOME_EASE_OUT })
        }
      ]
    }
  }
}

function fadeIn() {
  'worklet'
  return {
    initialValues: { opacity: 0 },
    animations: { opacity: withTiming(1, { duration: FADE_MS }) }
  }
}

function fadeOut() {
  'worklet'
  return {
    initialValues: { opacity: 1 },
    animations: { opacity: withTiming(0, { duration: FADE_MS }) }
  }
}

// A swipe from the left edge this far, or this fast, goes back, as on a pushed screen.
const EDGE_WIDTH = 24
const BACK_SHARE = 0.35
const BACK_VELOCITY = 600

/** A page over the menu: it slides in from the right as a pushed screen does, and back out, and a swipe
 *  from its left edge takes it back; Reduce Motion fades it. */
export function MobileHomeMenuPage({
  children,
  topInset,
  onBack
}: {
  children: ReactNode
  /** Room the page keeps above its header, which slides in with it. */
  topInset: number
  /** Absent beside the menu, where the page has nothing to go back to. */
  onBack?: () => void
}) {
  const styles = useThemedStyles(stylesSheet)
  const reduceMotion = useReduceMotion()
  const { width } = useWindowDimensions()
  const dragged = useSharedValue(0)
  const swipeBack = Gesture.Pan()
    .runOnJS(true)
    .enabled(onBack !== undefined)
    .hitSlop({ left: 0, width: EDGE_WIDTH })
    .activeOffsetX(10)
    .failOffsetY([-12, 12])
    .onUpdate((event) => dragged.set(Math.max(0, event.translationX)))
    .onEnd((event) => {
      if (event.translationX > width * BACK_SHARE || event.velocityX > BACK_VELOCITY) {
        dragged.set(withTiming(width, { duration: POP_MS, easing: HOME_EASE_OUT }))
        // The page has left by the time it unmounts, so its exit has nothing left to show.
        if (onBack) {
          setTimeout(onBack, reduceMotion ? 0 : POP_MS)
        }
      } else {
        dragged.set(withTiming(0, { duration: POP_MS, easing: HOME_EASE_OUT }))
      }
    })
  // Its own layer, so the drag never fights the enter and exit animations.
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dragged.get() }] }))
  return (
    <Animated.View
      style={styles.page}
      entering={reduceMotion ? fadeIn : pushIn}
      exiting={reduceMotion ? fadeOut : popOut}
    >
      <GestureDetector gesture={swipeBack}>
        <Animated.View style={[styles.fill, styles.page, { paddingTop: topInset }, dragStyle]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.groupedPage },
  fill: { flex: 1 }
}))
