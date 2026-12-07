import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFocusEffect, usePathname, useRouter } from 'expo-router'
import {
  isSideRailFocusedLast,
  markSideRailFocused,
  useSideRailContent,
  useSideRailStrip
} from '../../layout/side-rail'
import { useHomePanes } from '../../home/menu/home-panes'
import { requestHomeMenuIntent } from '../../home/menu/home-menu-bridge'
import {
  MobileSessionHeaderRail,
  sessionHeaderRailFits
} from '../../session/MobileSessionHeaderRail'
import { menuRailFits } from '../../home/menu/MobileHomeMenuRail'
import {
  samePageBar,
  type BridgePageBar,
  type BridgePageBarRail
} from '../bridge/native-capabilities/bridge-page-bar-rail'
import { MobilePageBarRail } from './MobilePageBarRail'
import {
  sameHeaderRail,
  type BridgeHeaderRail,
  type BridgeHeaderRailAnchor,
  type BridgeHeaderRailButton,
  type BridgeHeaderRailPress
} from '../bridge/native-capabilities/bridge-header-rail'
import type { BridgePageGeometry } from '../bridge/page-geometry/bridge-page-geometry'

// The chat header's claim or any other page bar's; the newer replaces the older, whichever kind.
type HeaderClaim =
  | { sessionId: string | null; header: BridgeHeaderRail; bar?: never }
  | { sessionId: string | null; bar: BridgePageBarRail; header?: never }
type WindowFrame = { x: number; y: number; width: number; height: number }

const MENU_PATHNAME = '/menu'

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
      markSideRailFocused(owner)
      setFocused(true)
      return () => setFocused(false)
    }, [owner])
  )
  // Kept while the drawer opens and closes over this chat, so its buttons never pop into the bar.
  const underDrawer = usePathname() === MENU_PATHNAME && isSideRailFocusedLast(owner)
  const held = claim?.sessionId === sessionId ? claim : null
  const shown =
    held !== null &&
    strip !== null &&
    (focused || underDrawer) &&
    !args.overlay &&
    !args.keyRailShown &&
    panes === null
  // New chat goes first when the keyboard leaves the column short; the bar takes them all back after.
  const fits = (newChat: boolean) =>
    strip === null
      ? false
      : held?.header
        ? sessionHeaderRailFits(strip.height, held.header, newChat)
        : held?.bar
          ? menuRailFits(strip.height, {
              top: held.bar.bar.top.length,
              bottom: held.bar.bar.bottom.length,
              newChat
            })
          : false
  const withNewChat = shown && fits(true)
  const drawn = withNewChat || (shown && fits(false))
  // The chat header's latest claim, which comes back when a page bar over it is released.
  const lastHeader = useRef<HeaderClaim | null>(null)
  const reportClaim = useCallback(
    (next: BridgeHeaderRail | null) => {
      lastHeader.current = next === null ? null : { sessionId, header: next }
      setClaim((previous) =>
        next === null
          ? previous?.header
            ? null
            : previous
          : previous?.sessionId === sessionId && sameHeaderRail(previous.header ?? null, next)
            ? previous
            : { sessionId, header: next }
      )
    },
    [sessionId]
  )
  // A release names its owner, so a page bar leaving never drops the one that replaced it.
  const reportBarClaim = useCallback(
    (owner: string | null, next: BridgePageBar | null) =>
      setClaim((previous) =>
        next === null || owner === null
          ? previous?.bar && (owner === null || previous.bar.owner === owner)
            ? lastHeader.current
            : previous
          : previous?.sessionId === sessionId &&
              previous.bar?.owner === owner &&
              samePageBar(previous.bar.bar, next)
            ? previous
            : { sessionId, bar: { owner, bar: next } }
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
    claim: drawn ? held : null,
    withNewChat,
    frame,
    reportClaim,
    reportBarClaim,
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
  const { claim, withNewChat } = rail
  const node = useMemo(() => {
    const press = (
      owner: string,
      button: BridgeHeaderRailButton,
      inWindow?: BridgeHeaderRailAnchor,
      id?: string
    ) => {
      const { frame } = latest.current
      const anchor =
        inWindow && frame
          ? { ...inWindow, x: inWindow.x - frame.x, y: inWindow.y - frame.y }
          : undefined
      latest.current.sendPress({
        button,
        owner,
        ...(id === undefined ? {} : { id }),
        ...(anchor ? { anchor } : {})
      })
    }
    if (claim?.header) {
      const { owner } = claim.header
      return (
        <MobileSessionHeaderRail
          header={claim.header}
          withNewChat={withNewChat}
          onPress={(button, anchor) => press(owner, button, anchor)}
        />
      )
    }
    if (claim?.bar) {
      const { owner } = claim.bar
      return (
        <MobilePageBarRail
          bar={claim.bar.bar}
          onPress={(id, anchor) => press(owner, 'bar', anchor, id)}
          // Through the page, whose leave guards (an unsaved edit, a dictation) settle it first.
          onNewChat={withNewChat ? () => press(owner, 'newChat') : undefined}
        />
      )
    }
    return null
  }, [claim, withNewChat])
  useSideRailContent(node)
}
