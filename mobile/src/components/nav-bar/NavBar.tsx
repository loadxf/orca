import { createContext, useContext, type ReactNode } from 'react'
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle
} from 'react-native'
import { ChevronDown } from 'lucide-react-native'
import { useReducedMotionEnabled } from '../../platform/accessibility/use-reduced-motion'
import { pressedStyle, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useWorkingSweep } from '../motion/use-working-motion'
import { MiddleCutFileName } from '../text/MiddleCutFileName'
import { NAV_BAR_BUTTON_SIZE, NavBarButtonOnSheetContext } from './NavBarButton'
import { NavBarRailHookContext } from './nav-bar-rail-context'

export const NAV_BAR_HEIGHT = 52

// Not in ViewProps' types; react-native-web forwards both to the DOM.
const HELD_ON_WEB = { inert: true, 'aria-hidden': true }

/** Set around bars in a narrow pane (the chat's sidebar): the sides hug their buttons, so the title
 *  takes the rest instead of what two buttons' floor on each side leaves it. */
export const NavBarCompactContext = createContext(false)

type NavBarProps = {
  /** Usually the back button; a side-panel or close button where a screen has no back. */
  leading?: ReactNode
  title?: string
  /** The title is a file name: a long one is cut in the middle so its extension stays. */
  fileTitle?: boolean
  /** Before the title, as a chat's avatar is. */
  titleLeading?: ReactNode
  /** One short line under the title: host, workspace, or a status. */
  subtitle?: ReactNode
  /** Replaces the title block, e.g. the session title that opens its details card. */
  center?: ReactNode
  /** At most two NavBarButtons; anything more belongs in the ⋯ menu. */
  trailing?: ReactNode
  /** A switcher or filter row under the title; it shares the bar's band, so the list slides under both. */
  accessory?: ReactNode
  style?: StyleProp<ViewStyle>
  /** On a grouped page (grey under white groups): the bar takes the page's grey, and its buttons a fill that reads on it. */
  grouped?: boolean
  /** From useCollapsingTitle: the title waits until the list's PageTitle has scrolled under the bar. */
  titleOpacity?: Animated.AnimatedInterpolation<number>
  dividerOpacity?: Animated.AnimatedInterpolation<number>
  /** From useRefreshHint: shown data is refreshing in the background. */
  refreshing?: boolean
  /** False keeps the buttons in the bar on a closed iPhone Duo, for a bar that hands them to its side column itself. */
  rail?: boolean
}

// The one top bar: leading button, a centred compact title, and up to two trailing buttons.
export function NavBar({
  leading,
  title,
  fileTitle = false,
  titleLeading,
  subtitle,
  center,
  trailing,
  accessory,
  style,
  grouped = false,
  titleOpacity,
  dividerOpacity,
  refreshing = false,
  rail = true
}: NavBarProps) {
  const styles = useThemedStyles(stylesSheet)
  const onSheet = useContext(NavBarButtonOnSheetContext)
  const compact = useContext(NavBarCompactContext)
  // On a closed iPhone Duo the buttons go down the side status column, and the bar keeps the title.
  const useRail = useContext(NavBarRailHookContext)
  const slots = useRail(leading, trailing, rail)
  // Drawn in the column, the buttons keep their places here unseen, so a menu drops from their corner.
  const held: ViewProps = slots.hidden
    ? {
        pointerEvents: 'none',
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
        // react-native-web drops the two above; inert takes the unseen buttons out of Tab order too.
        ...(Platform.OS === 'web' && HELD_ON_WEB)
      }
    : {}
  // No button shows in it and its title is the list's (or it has none): only a gap stays, so rows start higher.
  const bare =
    (titleOpacity !== undefined ||
      (title === undefined && subtitle === undefined && center === undefined)) &&
    (accessory === undefined || accessory === null) &&
    (slots.hidden || (slots.leading == null && slots.trailing == null))
  const bar = (
    <View style={styles.bar}>
      <View
        style={[styles.side, compact && styles.sideHug, slots.hidden && styles.placeHeld]}
        {...held}
      >
        {slots.leading}
      </View>
      <Animated.View
        style={[
          styles.center,
          compact && styles.centerFill,
          titleOpacity && { opacity: titleOpacity }
        ]}
      >
        {center ?? (
          <>
            {title !== undefined && titleLeading ? (
              <View style={styles.titleRow}>
                {titleLeading}
                <Text
                  style={[styles.title, styles.titleButtonText]}
                  numberOfLines={1}
                  accessibilityRole="header"
                >
                  {title}
                </Text>
              </View>
            ) : title !== undefined && fileTitle ? (
              <NavBarFileTitle title={title} />
            ) : title !== undefined ? (
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {title}
              </Text>
            ) : null}
            {subtitle !== undefined ? (
              typeof subtitle === 'string' ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : (
                <View style={styles.subtitleRow}>{subtitle}</View>
              )
            ) : null}
          </>
        )}
      </Animated.View>
      <View
        style={[
          styles.side,
          styles.trailing,
          compact && styles.sideHug,
          slots.hidden && styles.placeHeld
        ]}
        {...held}
      >
        {slots.trailing}
      </View>
    </View>
  )
  const divider = dividerOpacity ? (
    <Animated.View pointerEvents="none" style={[styles.divider, { opacity: dividerOpacity }]} />
  ) : null
  const chrome = [
    styles.chrome,
    grouped && styles.chromeGrouped,
    dividerOpacity && styles.chromeWithoutDivider
  ]
  if (bare) {
    return (
      <NavBarButtonOnSheetContext value={grouped || onSheet}>
        <View style={[styles.bareGap, grouped && styles.chromeGrouped, style]}>
          {/* Buttons a side column draws stay mounted, unseen, so the column keeps them; no title. */}
          <View style={styles.bareHeld} {...held}>
            {slots.leading}
            {slots.trailing}
          </View>
          {refreshing ? <NavBarRefreshLine /> : null}
        </View>
      </NavBarButtonOnSheetContext>
    )
  }
  return (
    <NavBarButtonOnSheetContext value={grouped || onSheet}>
      <View style={[...chrome, style]}>
        {bar}
        {accessory !== undefined && accessory !== null ? (
          <View style={styles.accessory}>{accessory}</View>
        ) : null}
        {divider}
        {refreshing ? <NavBarRefreshLine /> : null}
      </View>
    </NavBarButtonOnSheetContext>
  )
}

// Sits on its parent's bottom edge so the title, subtitle and accessory never move.
export function NavBarRefreshLine() {
  const styles = useThemedStyles(stylesSheet)
  const reducedMotion = useReducedMotionEnabled()
  const sweep = useWorkingSweep(reducedMotion === false)
  // Draw nothing until the preference is known, so a reveal never swaps shapes.
  if (reducedMotion === null) {
    return null
  }
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.refreshTrack}
    >
      <Animated.View
        ref={sweep.ref}
        onLayout={sweep.onLayout}
        style={[styles.refreshSegment, reducedMotion ? styles.refreshSegmentStill : sweep.style]}
      />
    </View>
  )
}

function NavBarFileTitle({ title }: { title: string }) {
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.fileTitle} accessible accessibilityRole="header" accessibilityLabel={title}>
      <MiddleCutFileName name={title} style={styles.title} />
    </View>
  )
}

/** A title that opens a picker, e.g. the diff screen's file name that opens Jump to file. */
export function NavBarTitleButton({
  title,
  fileTitle = false,
  subtitle,
  subtitleLead,
  onPress,
  accessibilityLabel
}: {
  title: string
  /** The title is a file name, cut in the middle so its extension stays. */
  fileTitle?: boolean
  subtitle?: string
  /** Before the subtitle and cut first when the line runs long, e.g. a folder before "Unstaged · 3 of 12". */
  subtitleLead?: string
  onPress: () => void
  accessibilityLabel: string
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.titleButton, pressed && pressedStyle]}
    >
      <View style={styles.titleButtonRow}>
        {fileTitle ? (
          <View style={styles.titleButtonText}>
            <MiddleCutFileName name={title} style={styles.title} />
          </View>
        ) : (
          <Text style={[styles.title, styles.titleButtonText]} numberOfLines={1}>
            {title}
          </Text>
        )}
        <ChevronDown size={14} color={colors.textSecondary} strokeWidth={2.2} />
      </View>
      {subtitle !== undefined && subtitleLead ? (
        <View style={styles.subtitleSplit}>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitleLead}
          </Text>
          <Text style={[styles.subtitle, styles.subtitleKept]} numberOfLines={1}>
            {` · ${subtitle}`}
          </Text>
        </View>
      ) : subtitle !== undefined ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  )
}

/** Subtitle text for a custom subtitle row, e.g. beside a connection dot. */
export function NavBarSubtitleText({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(stylesSheet)
  return (
    <Text style={styles.subtitle} numberOfLines={1}>
      {children}
    </Text>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  chrome: {
    backgroundColor: colors.bgBase,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle
  },
  bar: {
    height: NAV_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md
  },
  accessory: {
    paddingBottom: spacing.sm
  },
  chromeGrouped: {
    backgroundColor: colors.groupedPage
  },
  chromeWithoutDivider: {
    borderBottomColor: 'transparent'
  },
  bareGap: { height: spacing.sm, backgroundColor: colors.bgBase },
  bareHeld: { height: 0, overflow: 'hidden', flexDirection: 'row' },
  divider: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -StyleSheet.hairlineWidth,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle
  },
  refreshTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -StyleSheet.hairlineWidth,
    height: 2,
    overflow: 'hidden'
  },
  refreshSegment: {
    width: '28%',
    height: '100%',
    borderRadius: 1,
    backgroundColor: colors.textSecondary
  },
  refreshSegmentStill: {
    width: '100%',
    opacity: 0.45
  },
  // Equal sides keep the title centred whatever the buttons on either side; the floor fits two
  // buttons, so a long title truncates instead of covering them.
  side: {
    flex: 1,
    flexBasis: 0,
    minWidth: NAV_BAR_BUTTON_SIZE * 2 + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  trailing: {
    justifyContent: 'flex-end'
  },
  sideHug: { flex: 0, flexBasis: 'auto', minWidth: 0 },
  centerFill: { flex: 1, maxWidth: '100%' },
  placeHeld: {
    opacity: 0
  },
  center: {
    flexShrink: 1,
    maxWidth: '62%',
    alignItems: 'center'
  },
  title: {
    ...type.navTitle,
    color: colors.textPrimary
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '100%'
  },
  subtitleSplit: {
    flexDirection: 'row',
    maxWidth: '100%'
  },
  subtitleKept: {
    flexShrink: 0
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0
  },
  // A blank subtitle (a host name still loading) keeps its line, so the title never jumps when it arrives.
  subtitle: {
    ...type.navSubtitle,
    minHeight: type.navSubtitle.lineHeight,
    color: colors.textSecondary,
    flexShrink: 1
  },
  titleButton: {
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
    maxWidth: '100%'
  },
  titleButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '100%'
  },
  titleButtonText: {
    flexShrink: 1
  },
  fileTitle: {
    maxWidth: '100%'
  }
}))
