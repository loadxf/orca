import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useFocusEffect } from 'expo-router'
import { View } from 'react-native'
import { markSideRailFocused, useSideRailContent } from '../../layout/side-rail'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import {
  MENU_PRIMARY_BUTTON_SIZE,
  MENU_QUIET_BUTTON_SIZE,
  useMenuBarButtons,
  type MenuBarActions
} from './MobileHomeMenuBar'

/**
 * The menu's buttons where a closed iPhone Duo lays bars out, down its side status column, as the
 * Claude app's are: the sidebar button under the clock, Settings, Search and New chat at the foot.
 */
export function MobileHomeMenuRail(props: MenuBarActions) {
  const { panel, quiet, search, primary } = useMenuBarButtons(props)
  return (
    <MenuRailColumn
      top={panel}
      bottom={
        <>
          {quiet}
          {search}
          {primary}
        </>
      }
    />
  )
}

/** A side column's two groups: what a bar leads with under the clock, the rest at its foot. */
export function MenuRailColumn(props: { top: ReactNode; bottom: ReactNode }) {
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.rail}>
      <View style={styles.group}>{props.top}</View>
      <View style={styles.group}>{props.bottom}</View>
    </View>
  )
}

/**
 * Whether a column this tall holds `top` and `bottom` round buttons, and New chat under them; a
 * screen keeps its buttons in its bar where they would be cut off.
 */
export function menuRailFits(
  height: number,
  buttons: { top: number; bottom: number; newChat: boolean }
): boolean {
  const group = (count: number) => count * MENU_QUIET_BUTTON_SIZE + Math.max(0, count - 1) * GAP
  const foot = buttons.newChat
    ? group(buttons.bottom) + (buttons.bottom > 0 ? GAP : 0) + MENU_PRIMARY_BUTTON_SIZE
    : group(buttons.bottom)
  return 2 * GAP + group(buttons.top) + GAP + foot <= height
}

/** Draws the menu's buttons in the window's side status column while `active`. */
export function usePublishedMenuRail(active: boolean, props: MenuBarActions): void {
  // Home focused is the screen the strip belongs to, so a page left under a chat never takes it.
  const [owner] = useState(() => Symbol('home-menu-rail'))
  useFocusEffect(useCallback(() => markSideRailFocused(owner), [owner]))
  const { panel, onSearch, onOpenSettings, onNewChat, choosing } = props
  const node = useMemo(
    () =>
      active ? (
        <MobileHomeMenuRail
          panel={panel}
          onSearch={onSearch}
          onOpenSettings={onOpenSettings}
          onNewChat={onNewChat}
          choosing={choosing}
        />
      ) : null,
    [active, panel, onSearch, onOpenSettings, onNewChat, choosing]
  )
  useSideRailContent(node)
}

const GAP = spacing.md

const stylesSheet = themedStyleSheet(() => ({
  rail: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: GAP,
    overflow: 'hidden'
  },
  group: { alignItems: 'center', gap: GAP }
}))
