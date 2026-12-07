import { createContext, type ComponentType, type ReactNode } from 'react'

/** Set by a screen that starts New chat itself from its bar's side column, as Home does for its pages. */
export type NavBarRail = Readonly<{
  /** Absent until something can start a chat. */
  onNewChat?: () => void
  /** The main menu button's press (Home's pages go back to the menu); null where the menu shows already. */
  menu?: (() => void) | null
}>

export const NavBarRailContext = createContext<NavBarRail | null>(null)

/** What a bar draws in its own slots, and whether they only hold places while a side column draws them. */
export type NavBarSlots = { leading: ReactNode; trailing: ReactNode; hidden: boolean }

/** Hands a bar's buttons to the window's side column, if it has one; `enabled` false keeps them in the bar. */
export type UseNavBarRail = (
  leading: ReactNode,
  trailing: ReactNode,
  enabled: boolean
) => NavBarSlots

/** Keeps a bar's buttons in it: the default, and for bars inside another screen's panel. */
export const useBarOwnButtons: UseNavBarRail = (leading, trailing) => ({
  leading,
  trailing,
  hidden: false
})

/**
 * The app's root sets the hook that draws bar buttons in a side column (the native app's, or the
 * page's that asks the shell to); one constant for the app's life, so every bar calls the same hook.
 * Kept out of NavBar's imports so a screen's own module graph stays as light as the bar.
 */
export const NavBarRailHookContext = createContext<UseNavBarRail>(useBarOwnButtons)

/** What a round bar button hands a side column that draws it, as NavBarButton takes it. */
export type NavBarRailButtonProps = {
  icon: ComponentType<{ size?: number; color?: string; strokeWidth?: number }>
  accessibilityLabel: string
  onPress: () => void
  active?: boolean
  disabled?: boolean
  busy?: boolean
  iconColor?: string
  badge?: { count: number; color: string }
  /** The ref the bar gave the button, which a menu drops from. */
  anchorRef?: unknown
  /** The button's own node, which orders the column as the bar lays them out. */
  node: () => unknown
}

/** Takes each round button a bar slot renders, wherever it is nested, for a side column to draw. */
export type NavBarRailCollector = {
  register: (key: symbol, props: NavBarRailButtonProps) => void
  unregister: (key: symbol) => void
}

/** Set inside a page bar's slots; a sheet inside one sets null, so its buttons stay its own. */
export const NavBarRailCollectorContext = createContext<NavBarRailCollector | null>(null)

type RailAnchor = { x: number; y: number; width: number; height: number }

// Where a column-drawn button was pressed, by the ref its bar gave it, for that button's menu to drop from.
const railPressAnchors = new WeakMap<object, RailAnchor>()

export function setRailPressAnchor(ref: unknown, anchor: RailAnchor | null): void {
  if (typeof ref !== 'object' || ref === null) {
    return
  }
  if (anchor) {
    railPressAnchors.set(ref, anchor)
  } else {
    railPressAnchors.delete(ref)
  }
}

/** Where the button behind `ref` sits in a side column, while the column draws it; null in its bar. */
export function railPressAnchor(ref: unknown): RailAnchor | null {
  return typeof ref === 'object' && ref !== null ? (railPressAnchors.get(ref) ?? null) : null
}
