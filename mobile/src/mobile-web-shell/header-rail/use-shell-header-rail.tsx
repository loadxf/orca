import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFocusEffect, usePathname, useRouter } from 'expo-router'
import { useSideRailContent, useSideRailStrip } from '../../layout/side-rail'
import { useHomePanes } from '../../home/menu/home-panes'
import { requestHomeMenuIntent } from '../../home/menu/home-menu-bridge'
import {
  MobileSessionHeaderRail,
  sessionHeaderRailFits
} from '../../session/MobileSessionHeaderRail'
import {
  sameHeaderRail,
  type BridgeHeaderRail,
  type BridgeHeaderRailAnchor,
  type BridgeHeaderRailButton,
  type BridgeHeaderRailPress
} from '../bridge/native-capabilities/bridge-header-rail'
import type { BridgePageGeometry } from '../bridge/page-geometry/bridge-page-geometry'

type HeaderClaim = { sessionId: string | null; header: BridgeHeaderRail }
type WindowFrame = { x: number; y: number; width: number; height: number }

const MENU_PATHNAME = '/menu'
// The shell screen focused last: the one the menu drawer opens over when it opens.
let focusedLast: symbol | null = null

/**
 * The chat header's buttons this shell screen draws in a closed iPhone Duo's side status column,
 * as Home draws its menu's: while the page claims them, the screen is on top (or under the menu
 * drawer, which covers the column with its own) and one pane, and no terminal holds the column for
 * its keys. `geometry` tells the page, which then leaves them out.
 */
export function useShellHeaderRail(args: {
  /** The session on screen; a claim belongs to the document that made it. */
  sessionId: string | null
  overlay: boolean
  /** The terminal's keys hold the column. */
  keyRailShown: boolean
  pageFold: { geometry: BridgePageGeometry; frame: WindowFrame | null }
}) {
  const { sessionId } = args
  const strip = useSideRailStrip()
  const panes = useHomePanes()
  const router = useRouter()
  const [claim, setClaim] = useState<HeaderClaim | null>(null)
  const [owner] = useState(() => Symbol('shell-header-rail'))
  const [focused, setFocused] = useState(false)
  useFocusEffect(
    useCallback(() => {
      focusedLast = owner
      setFocused(true)
      return () => setFocused(false)
    }, [owner])
  )
  // Kept while the drawer opens and closes over this chat, so its buttons never pop into the bar.
  const underDrawer = usePathname() === MENU_PATHNAME && focusedLast === owner
  const header = claim?.sessionId === sessionId ? claim.header : null
  const shown =
    header !== null &&
    strip !== null &&
    (focused || underDrawer) &&
    !args.overlay &&
    !args.keyRailShown &&
    panes === null
  // New chat goes first when the keyboard leaves the column short; the bar takes them all back after.
  const withNewChat = shown && sessionHeaderRailFits(strip.height, header, true)
  const drawn = withNewChat || (shown && sessionHeaderRailFits(strip.height, header, false))
  const reportClaim = useCallback(
    (next: BridgeHeaderRail | null) =>
      setClaim((previous) =>
        next === null
          ? null
          : previous?.sessionId === sessionId && sameHeaderRail(previous.header, next)
            ? previous
            : { sessionId, header: next }
      ),
    [sessionId]
  )
  // The chat has settled its drafts and dictation; New chat is carried out on Home, as the drawer's is.
  // Only for the chat on top: a notify from a covered screen or an overlay's page starts nothing.
  const onTop = (focused || underDrawer) && !args.overlay
  const onTopRef = useRef(onTop)
  useLayoutEffect(() => {
    onTopRef.current = onTop
  }, [onTop])
  const startNewChat = useCallback(() => {
    if (!onTopRef.current) {
      return
    }
    requestHomeMenuIntent({ kind: 'new-chat' })
    router.dismissTo('/')
  }, [router])
  const { geometry, frame } = args.pageFold
  const pageGeometry = useMemo(
    () => (drawn ? { ...geometry, headerRail: true } : geometry),
    [drawn, geometry]
  )
  return {
    header: drawn ? header : null,
    withNewChat,
    frame,
    reportClaim,
    startNewChat,
    geometry: pageGeometry
  }
}

/** Draws the claimed buttons and hands each press, with where ⋯ sits in the page, to the page. */
export function usePublishedShellHeaderRail(
  rail: ReturnType<typeof useShellHeaderRail>,
  sendPress: (press: BridgeHeaderRailPress) => void
): void {
  // Held, so a new bridge identity or a moved WebView does not rebuild the node and flash the column.
  const latest = useRef({ sendPress, frame: rail.frame })
  useLayoutEffect(() => {
    latest.current = { sendPress, frame: rail.frame }
  }, [sendPress, rail.frame])
  const { header, withNewChat } = rail
  const node = useMemo(
    () =>
      header ? (
        <MobileSessionHeaderRail
          header={header}
          withNewChat={withNewChat}
          onPress={(button: BridgeHeaderRailButton, inWindow?: BridgeHeaderRailAnchor) => {
            const { frame } = latest.current
            const anchor =
              inWindow && frame
                ? { ...inWindow, x: inWindow.x - frame.x, y: inWindow.y - frame.y }
                : undefined
            latest.current.sendPress({ button, owner: header.owner, ...(anchor ? { anchor } : {}) })
          }}
        />
      ) : null,
    [header, withNewChat]
  )
  useSideRailContent(node)
}
