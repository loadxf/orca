import * as z from 'zod'

/**
 * Any page's top-bar buttons where a closed iPhone Duo lays bars out, down its side status column,
 * as the chat header's go there: the shell draws them from this description and hands each press
 * back on the header rail's press frame, naming the button's id.
 */

/** An older shell has no grant by this name, so the page keeps its buttons in its bar there. */
export const BRIDGE_PAGE_BAR_RAIL_GRANT = 'pageBarRail'

/** Page to shell, a notify on that grant: the bar's buttons to draw, or none for that owner. */
export const BRIDGE_PAGE_BAR_RAIL_CLAIM_NOTIFY = 'page-bar-rail-claim'

/** Page to shell, a notify on that grant: New chat was pressed and the page let it go, so start one. */
export const BRIDGE_PAGE_BAR_RAIL_NEW_CHAT_NOTIFY = 'page-bar-rail-new-chat'

/** The icons a page bar can hand over; a button with another stays, with its bar, in the page. */
export const PAGE_BAR_RAIL_ICON_NAMES = [
  'ChevronLeft',
  'X',
  'Ellipsis',
  'PanelLeft',
  'PanelLeftClose',
  'PanelLeftOpen',
  'Plus',
  'Pencil',
  'Search',
  'ListFilter',
  'RefreshCw',
  'RotateCw',
  'History',
  'GitBranch',
  'GitPullRequest',
  'GitMerge',
  'GitCommitHorizontal',
  'FolderOpen',
  'FileText',
  'Save',
  'Share',
  'Copy',
  'Users',
  'Inbox',
  'ListChecks',
  'MessageCircle',
  'Sparkles',
  'Settings',
  'Trash2',
  'Check',
  // NavBarSpinnerIcon, while a button's refresh runs.
  'Spinner'
] as const
export type PageBarRailIconName = (typeof PAGE_BAR_RAIL_ICON_NAMES)[number]

const owner = z.string().min(1).max(64)
const color = z.string().regex(/^(#[0-9a-fA-F]{3,8}|rgba?\([0-9., ]{5,40}\))$/)

export const BridgePageBarButtonSchema = z.object({
  /** Named back on its press. */
  id: z.string().min(1).max(32),
  icon: z.enum(PAGE_BAR_RAIL_ICON_NAMES),
  label: z.string().min(1).max(200),
  active: z.boolean().optional(),
  disabled: z.boolean().optional(),
  busy: z.boolean().optional(),
  iconColor: color.optional(),
  badge: z.object({ count: z.number().int().min(0).max(9999), color }).optional()
})
export type BridgePageBarButton = z.infer<typeof BridgePageBarButtonSchema>

/** What the bar leads with goes under the clock; what trails it, to the column's foot. */
export const BridgePageBarSchema = z.object({
  top: z.array(BridgePageBarButtonSchema).max(4),
  bottom: z.array(BridgePageBarButtonSchema).max(4)
})
export type BridgePageBar = z.infer<typeof BridgePageBarSchema>

/** The notify's fields beside its version and name: a release names its owner, so it never drops a successor's. */
export const BRIDGE_PAGE_BAR_RAIL_CLAIM_FIELDS = {
  owner,
  bar: BridgePageBarSchema.nullable()
}

export type BridgePageBarRail = { owner: string; bar: BridgePageBar }

export function samePageBar(a: BridgePageBar, b: BridgePageBar): boolean {
  const sameButtons = (x: readonly BridgePageBarButton[], y: readonly BridgePageBarButton[]) =>
    x.length === y.length &&
    x.every((button, i) => {
      const other = y[i]
      return (
        other !== undefined &&
        button.id === other.id &&
        button.icon === other.icon &&
        button.label === other.label &&
        button.active === other.active &&
        button.disabled === other.disabled &&
        button.busy === other.busy &&
        button.iconColor === other.iconColor &&
        button.badge?.count === other.badge?.count &&
        button.badge?.color === other.badge?.color
      )
    })
  return sameButtons(a.top, b.top) && sameButtons(a.bottom, b.bottom)
}
