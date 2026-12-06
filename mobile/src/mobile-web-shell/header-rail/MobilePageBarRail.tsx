import { useRef, type RefObject } from 'react'
import type { HostInstance } from 'react-native'
import { NavBarButton, NavBarButtonInRailContext } from '../../components/nav-bar/NavBarButton'
import { useMenuBarButtons } from '../../home/menu/MobileHomeMenuBar'
import { MenuRailColumn } from '../../home/menu/MobileHomeMenuRail'
import type { BridgeHeaderRailAnchor } from '../bridge/native-capabilities/bridge-header-rail'
import type {
  BridgePageBar,
  BridgePageBarButton
} from '../bridge/native-capabilities/bridge-page-bar-rail'
import { PAGE_BAR_RAIL_ICONS } from './page-bar-rail-icons'

const noSettings = () => {}

/**
 * A page bar's buttons down a closed iPhone Duo's side status column, as Home's pages lay theirs:
 * what the bar leads with under the clock, what trails it at the foot over New chat.
 */
export function MobilePageBarRail(props: {
  bar: BridgePageBar
  /** Each press says where its button sits, in window points, for a menu to drop from. */
  onPress: (id: string, anchor?: BridgeHeaderRailAnchor) => void
  /** Absent where the column has no room for it. */
  onNewChat?: () => void
}) {
  const { primary } = useMenuBarButtons({ onOpenSettings: noSettings, onNewChat: props.onNewChat })
  const buttons = (list: readonly BridgePageBarButton[]) =>
    list.map((button) => (
      <PageBarRailButton key={button.id} button={button} onPress={props.onPress} />
    ))
  return (
    <NavBarButtonInRailContext value>
      <MenuRailColumn
        top={buttons(props.bar.top)}
        bottom={
          <>
            {buttons(props.bar.bottom)}
            {primary}
          </>
        }
      />
    </NavBarButtonInRailContext>
  )
}

function PageBarRailButton(props: {
  button: BridgePageBarButton
  onPress: (id: string, anchor?: BridgeHeaderRailAnchor) => void
}) {
  const { button, onPress } = props
  const ref: RefObject<HostInstance | null> = useRef(null)
  const press = () => {
    const view = ref.current
    if (!view) {
      onPress(button.id)
      return
    }
    view.measureInWindow((x, y, width, height) => onPress(button.id, { x, y, width, height }))
  }
  return (
    <NavBarButton
      ref={ref}
      icon={PAGE_BAR_RAIL_ICONS[button.icon]}
      accessibilityLabel={button.label}
      onPress={press}
      active={button.active}
      disabled={button.disabled}
      busy={button.busy}
      iconColor={button.iconColor}
      badge={button.badge}
    />
  )
}
