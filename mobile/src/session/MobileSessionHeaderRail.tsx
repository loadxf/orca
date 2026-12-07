import { Bot, ChevronLeft, MoreHorizontal, PanelLeft } from 'lucide-react-native'
import { useRef } from 'react'
import type { HostInstance } from 'react-native'
import { NavBarButton, NavBarButtonInRailContext } from '../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMenuBarButtons } from '../home/menu/MobileHomeMenuBar'
import { MenuRailColumn, menuRailFits } from '../home/menu/MobileHomeMenuRail'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type {
  BridgeHeaderRail,
  BridgeHeaderRailAnchor,
  BridgeHeaderRailButton
} from '../mobile-web-shell/bridge/native-capabilities/bridge-header-rail'
import { TabCountContext, TabCountGlyph } from './tabs/MobileSessionTabsButton'
import { sessionTabCountLabel } from './session-tab-count'

const noSettings = () => {}

/**
 * A chat's header buttons down a closed iPhone Duo's side status column, as Home's menu lays its
 * bar there: the menu, the tab count right under it and Back under the clock; the bots panel and ⋯
 * at the foot over New chat.
 */
export function MobileSessionHeaderRail(props: {
  header: BridgeHeaderRail
  /** ⋯ says where it sits, in window points, for the page's menu to drop from. */
  onPress: (button: BridgeHeaderRailButton, anchor?: BridgeHeaderRailAnchor) => void
  /** False where the column has no room for it. */
  withNewChat: boolean
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const { header, onPress } = props
  const moreRef = useRef<HostInstance>(null)
  // New chat goes through the page, which settles the chat's drafts and dictation before it leaves.
  const { primary } = useMenuBarButtons({
    onOpenSettings: noSettings,
    onNewChat: props.withNewChat ? () => onPress('newChat') : undefined
  })
  const pressMore = () => {
    const button = moreRef.current
    if (!button) {
      onPress('more')
      return
    }
    button.measureInWindow((x, y, width, height) => onPress('more', { x, y, width, height }))
  }
  return (
    <NavBarButtonInRailContext value>
      <MenuRailColumn
        top={
          <>
            {header.menu ? (
              <NavBarButton
                accessibilityLabel={t('session.header.openMenu', 'Open menu')}
                icon={PanelLeft}
                onPress={() => onPress('menu')}
              />
            ) : null}
            <TabCountContext.Provider value={header.tabCount}>
              <NavBarButton
                icon={TabCountGlyph}
                active={header.sidebarOpen}
                accessibilityLabel={sessionTabCountLabel(t, header.tabCount, header.needYou)}
                badge={{ count: header.needYou, color: colors.agentQuestion }}
                onPress={() => onPress('tabs')}
              />
            </TabCountContext.Provider>
            {header.back ? (
              <NavBarButton
                accessibilityLabel={t('session.header.backToWorktrees', 'Back to worktrees')}
                icon={ChevronLeft}
                onPress={() => onPress('back')}
              />
            ) : null}
          </>
        }
        bottom={
          <>
            {header.bots ? (
              <NavBarButton
                accessibilityLabel={t('home.tabs.bots', 'Bots')}
                icon={Bot}
                onPress={() => onPress('bots')}
              />
            ) : null}
            <NavBarButton
              ref={moreRef}
              accessibilityLabel={t('session.header.moreActions', 'More session actions')}
              icon={MoreHorizontal}
              onPress={pressMore}
            />
            {primary}
          </>
        }
      />
    </NavBarButtonInRailContext>
  )
}

/** Whether a column this tall holds the chat's buttons, with or without New chat under them. */
export function sessionHeaderRailFits(
  height: number,
  header: BridgeHeaderRail,
  newChat: boolean
): boolean {
  const top = Number(header.back) + Number(header.menu) + 1
  return menuRailFits(height, { top, bottom: 1 + Number(header.bots === true), newChat })
}
