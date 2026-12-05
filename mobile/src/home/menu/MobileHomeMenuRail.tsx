import { PanelLeft, Search } from 'lucide-react-native'
import { useMemo } from 'react'
import { View } from 'react-native'
import { useSideRailContent } from '../../layout/side-rail'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { HomeMenuPanelButton } from './MobileHomeMenu'
import { MenuRoundButton, useMenuBarButtons, type MenuBarActions } from './MobileHomeMenuBar'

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
  const styles = useThemedStyles(stylesSheet)
  const { quiet, primary } = useMenuBarButtons(props)
  return (
    <View style={styles.rail}>
      <View style={styles.group}>
        {props.panel ? (
          <MenuRoundButton
            label={props.panel.accessibilityLabel}
            icon={PanelLeft}
            onPress={props.panel.onPress}
          />
        ) : null}
      </View>
      <View style={styles.group}>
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
      </View>
    </View>
  )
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

const stylesSheet = themedStyleSheet(() => ({
  rail: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    overflow: 'hidden'
  },
  group: { alignItems: 'center', gap: spacing.md }
}))
