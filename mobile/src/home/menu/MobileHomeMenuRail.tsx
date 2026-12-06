import { PanelLeft, Search } from 'lucide-react-native'
import { useMemo, type ReactNode } from 'react'
import { View } from 'react-native'
import { useSideRailContent } from '../../layout/side-rail'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { HomeMenuPanelButton } from './MobileHomeMenu'
import {
  MENU_PRIMARY_BUTTON_SIZE,
  MENU_QUIET_BUTTON_SIZE,
  MenuRoundButton,
  useMenuBarButtons,
  type MenuBarActions
} from './MobileHomeMenuBar'

type MenuRailProps = MenuBarActions & {
  panel?: HomeMenuPanelButton | null
  /** Absent until there is something to search. */
  onSearch?: () => void
}

/**
 * The menu's buttons where a closed iPhone Duo lays bars out, down its side status column, as the
 * Claude app's are: the sidebar button under the clock, Settings, Search and New chat at the foot.
 */
export function MobileHomeMenuRail(props: MenuRailProps) {
  const t = useMobileTranslation()
  const { quiet, primary } = useMenuBarButtons(props)
  return (
    <MenuRailColumn
      top={
        props.panel ? (
          <MenuRoundButton
            label={props.panel.accessibilityLabel}
            icon={PanelLeft}
            onPress={props.panel.onPress}
          />
        ) : null
      }
      bottom={
        <>
          {quiet}
          {/* While New chat's choices show, the column only cancels or starts. */}
          {props.onSearch && !props.choosing ? (
            <MenuRoundButton
              label={t('home.menu.search', 'Search')}
              icon={Search}
              onPress={props.onSearch}
            />
          ) : null}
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
export function usePublishedMenuRail(active: boolean, props: MenuRailProps): void {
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
