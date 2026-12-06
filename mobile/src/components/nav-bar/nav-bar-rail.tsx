import {
  Children,
  Fragment,
  isValidElement,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react'
import { useRouter } from 'expo-router'
// The context itself, not useIsFocused: a bar drawn outside a screen (a test, a root portal) has none and must not throw.
import { IsFocusedContext } from 'expo-router/build/react-navigation/core/useIsFocused'
import { useSideRailContent, useSideRailStrip } from '../../layout/side-rail'
import { useMenuBarButtons } from '../../home/menu/MobileHomeMenuBar'
import { MenuRailColumn, menuRailFits } from '../../home/menu/MobileHomeMenuRail'
import { useHomePanes } from '../../home/menu/home-panes'
import { requestHomeMenuIntent, useHomeMenuData } from '../../home/menu/home-menu-bridge'
import { NavBarButtonInRailContext } from './NavBarButton'
import { NavBarRailContext, type NavBarSlots } from './nav-bar-rail-context'
import { railTopOrder } from './nav-bar-rail-order'

const noSettings = () => {}

type RailButtons = { top: ReactNode; bottom: ReactNode }

// A bar's buttons, counting each inside a fragment.
function buttonCount(node: ReactNode): number {
  return Children.toArray(node).reduce<number>(
    (total, child) =>
      total +
      (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
        ? buttonCount(child.props.children)
        : 1),
    0
  )
}

// The bar's leading buttons as the column's top group: the sidebar button first, then Back.
function railTop(node: ReactNode): ReactNode[] {
  const flat = (child: ReactNode): ReactNode[] =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? Children.toArray(child.props.children).flatMap(flat)
      : [child]
  const icon = (child: ReactNode) =>
    isValidElement<{ icon?: unknown }>(child) ? child.props.icon : undefined
  return railTopOrder(Children.toArray(node).flatMap(flat), icon)
}

// The bar's latest buttons, so the column shows one stable node and redraws only its buttons.
function createRailSlot() {
  let buttons: RailButtons = { top: null, bottom: null }
  const listeners = new Set<() => void>()
  return {
    read: () => buttons,
    write: (next: RailButtons) => {
      buttons = next
      for (const listener of listeners) {
        listener()
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}

type RailSlot = ReturnType<typeof createRailSlot>

function NavBarRailColumn({ slot }: { slot: RailSlot }) {
  const buttons = useSyncExternalStore(slot.subscribe, slot.read)
  return (
    <NavBarButtonInRailContext value>
      <MenuRailColumn top={buttons.top} bottom={buttons.bottom} />
    </NavBarButtonInRailContext>
  )
}

/**
 * Draws the focused screen's bar buttons down a closed iPhone Duo's side status column, as Home's
 * menu draws its own and the Claude app draws every bar's: what the bar leads with under the clock,
 * what trails it at the foot over New chat. The bar keeps its title, and its buttons where the
 * column is too short for them, on a sheet's own bar (`enabled` false), and in two panes.
 */
export function useNavBarRail(
  leading: ReactNode,
  trailing: ReactNode,
  enabled: boolean
): NavBarSlots {
  const screen = useContext(NavBarRailContext)
  const focused = useContext(IsFocusedContext) === true
  const strip = useSideRailStrip()
  const panes = useHomePanes()
  const router = useRouter()
  const paired = (useHomeMenuData()?.hostCatalog.length ?? 0) > 0
  const counts = { top: buttonCount(leading), bottom: buttonCount(trailing) }
  const fits = (newChat: boolean) =>
    strip !== null && menuRailFits(strip.height, { ...counts, newChat })
  // New chat is carried out on Home, as the menu drawer's is; Home's own pages start it in place.
  const startNewChat =
    screen?.onNewChat ??
    (paired
      ? () => {
          requestHomeMenuIntent({ kind: 'new-chat' })
          router.dismissTo('/')
        }
      : undefined)
  const onNewChat = startNewChat && fits(true) ? startNewChat : undefined
  const { primary } = useMenuBarButtons({ onOpenSettings: noSettings, onNewChat })
  const shown =
    enabled && focused && panes === null && counts.top + counts.bottom > 0 && fits(false)
  const [slot] = useState(createRailSlot)
  useLayoutEffect(() => {
    slot.write({
      top: railTop(leading),
      bottom: (
        <>
          {trailing}
          {primary}
        </>
      )
    })
  })
  // Shown or taken down only as `shown` flips, so the column never flashes as the bar redraws.
  const node = useMemo(() => (shown ? <NavBarRailColumn slot={slot} /> : null), [shown, slot])
  useSideRailContent(node)
  return shown
    ? { leading: undefined, trailing: undefined, hidden: false }
    : { leading, trailing, hidden: false }
}
