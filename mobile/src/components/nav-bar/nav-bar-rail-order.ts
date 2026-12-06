import { PanelLeft, PanelLeftClose, PanelLeftOpen } from 'lucide-react-native'

const SIDEBAR_ICONS: readonly unknown[] = [PanelLeft, PanelLeftOpen, PanelLeftClose]

/** A side column leads with the sidebar button, then Back, as the chat's does; the rest keep their order. */
export function railTopOrder<T>(buttons: readonly T[], iconOf: (button: T) => unknown): T[] {
  const sidebar = (button: T) => SIDEBAR_ICONS.includes(iconOf(button))
  return [...buttons.filter(sidebar), ...buttons.filter((button) => !sidebar(button))]
}
