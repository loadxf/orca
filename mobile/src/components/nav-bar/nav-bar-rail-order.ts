import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { PanelLeft, PanelLeftClose, PanelLeftOpen } from 'lucide-react-native'

const SIDEBAR_ICONS: readonly unknown[] = [PanelLeft, PanelLeftOpen, PanelLeftClose]

/** A side column leads with the sidebar button, then Back, as the chat's does; the rest keep their order. */
export function railTopOrder<T>(buttons: readonly T[], iconOf: (button: T) => unknown): T[] {
  const sidebar = (button: T) => SIDEBAR_ICONS.includes(iconOf(button))
  return [...buttons.filter(sidebar), ...buttons.filter((button) => !sidebar(button))]
}

/** Whether a bar's slot already holds a sidebar (main menu) button, however fragments nest it. */
export function holdsSidebarButton(node: ReactNode): boolean {
  return Children.toArray(node).some((child) =>
    isValidElement<{ children?: ReactNode; icon?: unknown }>(child)
      ? child.type === Fragment
        ? holdsSidebarButton(child.props.children)
        : SIDEBAR_ICONS.includes(child.props.icon)
      : false
  )
}
