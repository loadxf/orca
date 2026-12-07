import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react'
import { useScreenFocused } from '../../navigation/use-screen-focused'
import { usePageBridgeClientIfPresent } from '../../transport/connection/client-context.web'
import { usePageGeometry } from '../../layout/reserved-regions.web'
import { onPageHeaderRailPress } from '../../mobile-web-shell/bridge/native-capabilities/bridge-header-rail'
import {
  BridgePageBarSchema,
  type BridgePageBar
} from '../../mobile-web-shell/bridge/native-capabilities/bridge-page-bar-rail'
import { pageBarRailIconName } from '../../mobile-web-shell/header-rail/page-bar-rail-icons'
import {
  NavBarRailCollectorContext,
  NavBarRailContext,
  setRailPressAnchor,
  type NavBarRailButtonProps,
  type NavBarRailCollector,
  type NavBarSlots
} from './nav-bar-rail-context'
import { holdsSidebarButton, railTopOrder } from './nav-bar-rail-order'
import { PanelLeft } from 'lucide-react-native'
import { NavBarButton } from './NavBarButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMenuDrawerGrant } from '../../session/use-menu-drawer-grant'
import { leavePageThroughGuards } from './page-leave-guards'
import { createPageBarRailClaims, type PageBarRailClaims } from './page-bar-rail-claims'
import { recomputeOn } from '../../hooks/recompute-on'

type Group = 'top' | 'bottom'
type Entry = { group: Group; props: NavBarRailButtonProps; shape: string }

let nextOwner = 0

// What the shell draws of a button; a new onPress alone is read at press time and redraws nothing.
function buttonShape(props: NavBarRailButtonProps): string {
  return JSON.stringify([
    pageBarRailIconName(props.icon),
    props.accessibilityLabel,
    props.active === true,
    props.disabled === true,
    props.busy === true,
    props.iconColor ?? null,
    props.badge?.count ?? 0,
    props.badge?.color ?? null
  ])
}

// The bar's round buttons, wherever its slots nest them (a menu's own ⋯ included).
function createCollector() {
  const entries = new Map<symbol, Entry>()
  const listeners = new Set<() => void>()
  let version = 0
  const changed = () => {
    version += 1
    for (const listener of listeners) {
      listener()
    }
  }
  const group = (name: Group): NavBarRailCollector => ({
    register: (key, props) => {
      const shape = buttonShape(props)
      const previous = entries.get(key)
      if (previous && previous.shape === shape && previous.group === name) {
        // Same entry object, so a described bar built before still presses the newest onPress.
        previous.props = props
        return
      }
      entries.set(key, { group: name, props, shape })
      changed()
    },
    unregister: (key) => {
      if (entries.delete(key)) {
        changed()
      }
    }
  })
  return {
    top: group('top'),
    bottom: group('bottom'),
    entries: () => [...entries.values()],
    version: () => version,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}

type Positioned = { compareDocumentPosition: (other: Positioned) => number }

function positioned(node: unknown): node is Positioned {
  return (
    typeof node === 'object' &&
    node !== null &&
    'compareDocumentPosition' in node &&
    typeof node.compareDocumentPosition === 'function'
  )
}

const DOCUMENT_POSITION_FOLLOWING = 4

// As the bar lays them out, not as they mounted: a button that appears later keeps its place.
function inLayoutOrder(a: Entry, b: Entry): number {
  const first = a.props.node()
  const second = b.props.node()
  if (!positioned(first) || !positioned(second) || first === second) {
    return 0
  }
  return first.compareDocumentPosition(second) & DOCUMENT_POSITION_FOLLOWING ? -1 : 1
}

type DescribedBar = { bar: BridgePageBar; pressed: Map<string, Entry> }

// The bar as the shell draws it, with each button's id; null when one has an icon it cannot draw.
function describeBar(entries: readonly Entry[]): DescribedBar | null {
  const pressed = new Map<string, Entry>()
  const groupOf = (name: Group) => {
    const inGroup = entries.filter((entry) => entry.group === name).sort(inLayoutOrder)
    const ordered = name === 'top' ? railTopOrder(inGroup, (entry) => entry.props.icon) : inGroup
    return ordered.map((entry, index) => {
      const id = `${name[0]}${index}`
      pressed.set(id, entry)
      const { props } = entry
      return {
        id,
        icon: pageBarRailIconName(props.icon),
        label: props.accessibilityLabel,
        ...(props.active ? { active: true } : {}),
        ...(props.disabled ? { disabled: true } : {}),
        ...(props.busy ? { busy: true } : {}),
        ...(props.iconColor ? { iconColor: props.iconColor } : {}),
        ...(props.badge && props.badge.count > 0 ? { badge: props.badge } : {})
      }
    })
  }
  // The shell refuses a description it cannot parse, so only one it would parse is sent.
  const parsed = BridgePageBarSchema.safeParse({ top: groupOf('top'), bottom: groupOf('bottom') })
  if (!parsed.success || parsed.data.top.length + parsed.data.bottom.length === 0) {
    return null
  }
  return { bar: parsed.data, pressed }
}

// One claim stack per page document's bridge client.
const pageClaims = new WeakMap<object, PageBarRailClaims>()

function claimsOf(client: NonNullable<ReturnType<typeof usePageBridgeClientIfPresent>>) {
  let claims = pageClaims.get(client)
  if (!claims) {
    claims = createPageBarRailClaims((owner, bar) => {
      client.notifyPageBarRail(owner, bar)
    })
    pageClaims.set(client, claims)
  }
  return claims
}

const noClaims = { subscribe: () => () => undefined, top: () => null }

/**
 * On a closed iPhone Duo the shell draws this bar's buttons down its side status column, which the
 * WebView cannot reach, as it draws the chat header's: each round button in the bar's slots reports
 * itself, the page describes them to the shell and takes each press back, and the slots stay
 * mounted but unseen. A button the shell cannot draw keeps the whole bar here. Of a page's bars,
 * the one mounted last (a sub-page's over its screen's) holds the column.
 */
export function usePageNavBarRail(
  barLeading: ReactNode,
  trailing: ReactNode,
  enabled: boolean
): NavBarSlots {
  const client = usePageBridgeClientIfPresent()
  const t = useMobileTranslation()
  // A detail beside the computer's list (whose bar has it) leaves the main menu to the list.
  const besideMenu = useContext(NavBarRailContext)?.menu === null
  const menuDrawer = useMenuDrawerGrant() && !besideMenu
  // Every page's bar (not a sheet's) leads with the app's main menu, the native drawer, whatever the layout.
  const leading =
    enabled && menuDrawer && !holdsSidebarButton(barLeading) ? (
      <>
        <NavBarButton
          icon={PanelLeft}
          accessibilityLabel={t('session.header.openMenu', 'Open menu')}
          onPress={() => leavePageThroughGuards(() => client?.notifyNavigate('/menu', false))}
        />
        {barLeading}
      </>
    ) : (
      barLeading
    )
  const focused = useScreenFocused()
  const geometry = usePageGeometry()
  const [mounted] = useState(() => (nextOwner += 1))
  const owner = `bar-${mounted}`
  const [collector] = useState(createCollector)
  const version = useSyncExternalStore(collector.subscribe, collector.version)
  const claims = client ? claimsOf(client) : null
  const holder = useSyncExternalStore(
    claims?.subscribe ?? noClaims.subscribe,
    claims?.top ?? noClaims.top
  )
  const collecting = enabled && geometry.sideRail && client !== null
  const described = collecting
    ? recomputeOn([version], () => describeBar(collector.entries()))
    : null
  const claiming = claims !== null && focused && described !== null
  const drawn = geometry.headerRail === true && claiming && holder === owner
  const latest = useRef({ described, drawn })
  useLayoutEffect(() => {
    latest.current = { described, drawn }
  })
  const barKey = described ? JSON.stringify(described.bar) : null
  // Whole state on every change, as the chat header's claim is, so a dropped frame cannot stick.
  useEffect(() => {
    const claim = latest.current.described?.bar
    if (claims && claiming && claim) {
      claims.claim(owner, mounted, claim)
    }
  }, [claims, claiming, owner, mounted, barKey])
  useEffect(() => {
    if (!claims || !claiming) {
      return undefined
    }
    return () => claims.release(owner)
  }, [claims, claiming, owner])
  // Back in its bar, a button's menu drops from the bar again.
  useEffect(() => {
    if (drawn) {
      return undefined
    }
    for (const entry of collector.entries()) {
      setRailPressAnchor(entry.props.anchorRef, null)
    }
    return undefined
  }, [drawn, collector])
  useEffect(
    () =>
      onPageHeaderRailPress((press) => {
        // Only while this bar is the one drawn: a press in flight across a switch is not its own.
        if (press.owner !== owner || !latest.current.drawn) {
          return
        }
        if (press.button === 'newChat') {
          leavePageThroughGuards(() => client?.notifyPageBarRailNewChat())
          return
        }
        const button =
          press.button === 'bar' && press.id !== undefined
            ? latest.current.described?.pressed.get(press.id)?.props
            : undefined
        if (button && !button.disabled) {
          setRailPressAnchor(button.anchorRef, press.anchor ?? null)
          button.onPress()
        }
      }),
    [client, owner]
  )
  // Always the same providers around the slots, so turning the column on or off never remounts them.
  return {
    leading: (
      <NavBarRailCollectorContext value={collecting ? collector.top : null}>
        {leading}
      </NavBarRailCollectorContext>
    ),
    trailing: (
      <NavBarRailCollectorContext value={collecting ? collector.bottom : null}>
        {trailing}
      </NavBarRailCollectorContext>
    ),
    hidden: drawn
  }
}
