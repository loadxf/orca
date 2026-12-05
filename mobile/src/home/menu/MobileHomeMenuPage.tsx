import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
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

/** A page over the menu: it slides in from the right as a pushed screen does, and back out; Reduce Motion fades it. */
export function MobileHomeMenuPage({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(stylesSheet)
  const reduceMotion = useReduceMotion()
  return (
    <Animated.View
      style={styles.page}
      entering={reduceMotion ? fadeIn : pushIn}
      exiting={reduceMotion ? fadeOut : popOut}
    >
      {children}
    </Animated.View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.groupedPage }
}))
