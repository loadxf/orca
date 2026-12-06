import type { EdgeInsets } from 'react-native-safe-area-context'

const MENU_WIDTH = 252
const ANCHOR_GAP = 6
const EDGE_INSET = 8

/** The button a menu drops from, in the menu's window. */
export type PullDownMenuAnchor = { x: number; y: number; width: number; height: number }

/** Below the button, or above it when the button sits in the lower half. */
export type PullDownMenuPlacement = { left: number; width: number; maxHeight: number } & (
  | { top: number }
  | { bottom: number }
)

/** Right-aligned to the button, then kept inside the window's safe area. */
export function placePullDownMenu(args: {
  anchor: PullDownMenuAnchor
  window: { width: number; height: number }
  insets: EdgeInsets
  /** What the software keyboard covers of the window's foot; the menu keeps above it. */
  keyboardHeight?: number
}): PullDownMenuPlacement {
  const { anchor, window, insets } = args
  const keyboard = Math.max(0, args.keyboardHeight ?? 0)
  const foot = Math.max(insets.bottom, keyboard)
  const minLeft = insets.left + EDGE_INSET
  const maxRight = window.width - insets.right - EDGE_INSET
  const width = Math.max(0, Math.min(MENU_WIDTH, maxRight - minLeft))
  const left = Math.max(minLeft, Math.min(anchor.x + anchor.width - width, maxRight - width))
  // Long menus scroll instead of running off a short (landscape) screen.
  if (anchor.y + anchor.height / 2 > (window.height - keyboard) / 2) {
    const bottom = window.height - anchor.y + ANCHOR_GAP
    return {
      left,
      width,
      bottom,
      maxHeight: Math.max(0, window.height - bottom - insets.top - EDGE_INSET)
    }
  }
  const top = anchor.y + anchor.height + ANCHOR_GAP
  return {
    left,
    width,
    top,
    maxHeight: Math.max(0, window.height - top - foot - EDGE_INSET)
  }
}
