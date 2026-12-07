import * as z from 'zod'

/**
 * The chat header's buttons where a closed iPhone Duo lays bars out, down its side status column:
 * the shell draws them there for the page and hands each press back, as it does the key rail.
 */

/**
 * The grant a chat route declares, optionally, when it hands its header's buttons to the shell
 * and takes their presses back. An older page declares none, so its buttons stay in its bar.
 */
export const BRIDGE_HEADER_RAIL_GRANT = 'headerRail'

/** Page to shell, a notify on that grant: the buttons to draw, or none. */
export const BRIDGE_HEADER_RAIL_CLAIM_NOTIFY = 'header-rail-claim'

/** Page to shell, a notify on that grant: the chat has settled its leave, so start a new chat. */
export const BRIDGE_HEADER_RAIL_NEW_CHAT_NOTIFY = 'header-rail-new-chat'

/** Shell to page, a frame: one press of a header button drawn in the column. */
export const BRIDGE_HEADER_RAIL_PRESS_FRAME = 'headerRailPress'

/** `bar`: a page bar's button (bridge-page-bar-rail), named by the press's `id`. */
export const BRIDGE_HEADER_RAIL_BUTTONS = [
  'back',
  'menu',
  'more',
  'tabs',
  'newChat',
  'bar',
  'bots'
] as const
export type BridgeHeaderRailButton = (typeof BRIDGE_HEADER_RAIL_BUTTONS)[number]

const owner = z.string().min(1).max(64)
const coordinate = z.number().finite()

/** Where a pressed button sits, in the page's px, for a menu to drop from. */
export const BridgeHeaderRailAnchorSchema = z.object({
  x: coordinate,
  y: coordinate,
  width: coordinate,
  height: coordinate
})
export type BridgeHeaderRailAnchor = z.infer<typeof BridgeHeaderRailAnchorSchema>

/** The press frame's fields, beside its version. */
export const BRIDGE_HEADER_RAIL_PRESS_FIELDS = {
  type: z.literal(BRIDGE_HEADER_RAIL_PRESS_FRAME),
  button: z.enum(BRIDGE_HEADER_RAIL_BUTTONS),
  /** The claim the press was drawn from; a header that has since replaced it ignores the press. */
  owner,
  id: z.string().min(1).max(32).optional(),
  anchor: BridgeHeaderRailAnchorSchema.optional()
}

const count = z.number().int().min(0).max(9999)

export const BridgeHeaderRailSchema = z.object({
  /** The header that claimed the column, named back on each press. */
  owner,
  /** Back to the computer's page the chat was opened from. */
  back: z.boolean(),
  /** The menu drawer; ⋯ and the tab count always show. */
  menu: z.boolean(),
  tabCount: count,
  /** Other tabs that need you, on the tab count's corner. */
  needYou: count,
  /** The tabs sidebar is showing. */
  sidebarOpen: z.boolean(),
  /** The page opens the bots panel on a `bots` press; an older page sends none, so the shell shows no button. */
  bots: z.boolean().optional()
})
export type BridgeHeaderRail = z.infer<typeof BridgeHeaderRailSchema>

export function sameHeaderRail(a: BridgeHeaderRail | null, b: BridgeHeaderRail | null): boolean {
  if (!a || !b) {
    return a === b
  }
  return (
    a.owner === b.owner &&
    a.back === b.back &&
    a.menu === b.menu &&
    a.tabCount === b.tabCount &&
    a.needYou === b.needYou &&
    a.sidebarOpen === b.sidebarOpen &&
    a.bots === b.bots
  )
}

export type BridgeHeaderRailPress = {
  button: BridgeHeaderRailButton
  owner: string
  id?: string
  anchor?: BridgeHeaderRailAnchor
}

const pressListeners = new Set<(press: BridgeHeaderRailPress) => void>()

/** Page side: runs `listener` for each press on the header buttons the shell draws. */
export function onPageHeaderRailPress(
  listener: (press: BridgeHeaderRailPress) => void
): () => void {
  pressListeners.add(listener)
  return () => pressListeners.delete(listener)
}

export function emitPageHeaderRailPress(press: BridgeHeaderRailPress): void {
  for (const listener of pressListeners) {
    listener(press)
  }
}
