import {
  Children,
  Fragment,
  isValidElement,
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react'
import { NavBarButtonInRailContext } from '../../components/nav-bar/NavBarButton'
import { useSideRailContent, useSideRailStrip } from '../../layout/side-rail'
import { useMenuBarButtons } from './MobileHomeMenuBar'
import { MenuRailColumn, menuRailFits } from './MobileHomeMenuRail'

/** Set by Home while a page over its menu lays its bar down the side status column. */
export type HomePageRail = Readonly<{
  /** Absent until something can start a chat. */
  onNewChat?: () => void
}>

export const HomePageRailContext = createContext<HomePageRail | null>(null)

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

// The page's latest buttons, so the column shows one stable node and redraws only its buttons.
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

function HomePageRailColumn({ slot }: { slot: RailSlot }) {
  const buttons = useSyncExternalStore(slot.subscribe, slot.read)
  return (
    <NavBarButtonInRailContext value>
      <MenuRailColumn top={buttons.top} bottom={buttons.bottom} />
    </NavBarButtonInRailContext>
  )
}

/**
 * Draws a Home page bar's buttons down a closed iPhone Duo's side status column, as Home's menu
 * draws its own: Back under the clock, the page's buttons at the foot over New chat. True while it
 * does, so the bar leaves them out; false where the column is too short to hold them.
 */
export function usePublishedHomePageRail(leading: ReactNode, trailing: ReactNode): boolean {
  const rail = useContext(HomePageRailContext)
  const strip = useSideRailStrip()
  const counts = { top: buttonCount(leading), bottom: buttonCount(trailing) }
  const fits = (newChat: boolean) =>
    strip !== null && menuRailFits(strip.height, { ...counts, newChat })
  const onNewChat = rail?.onNewChat && fits(true) ? rail.onNewChat : undefined
  const { primary } = useMenuBarButtons({ onOpenSettings: noSettings, onNewChat })
  const shown = rail !== null && fits(false)
  const [slot] = useState(createRailSlot)
  useLayoutEffect(() => {
    slot.write({
      top: leading,
      bottom: (
        <>
          {trailing}
          {primary}
        </>
      )
    })
  })
  // Shown or taken down only as `shown` flips; Home sets the context only while it is on top.
  const node = useMemo(() => (shown ? <HomePageRailColumn slot={slot} /> : null), [shown, slot])
  useSideRailContent(node)
  return shown
}
