import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { usePageBridgeClientIfPresent } from '../transport/connection/client-context.web'
import { usePageGeometry } from '../layout/reserved-regions.web'
import {
  onPageHeaderRailPress,
  type BridgeHeaderRail,
  type BridgeHeaderRailAnchor,
  type BridgeHeaderRailButton
} from '../mobile-web-shell/bridge/native-capabilities/bridge-header-rail'

// The focused chat's header holds the claim, so a header leaving never drops its successor's.
let holder: string | null = null
let nextOwner = 0

/**
 * Asks the shell to draw this header's buttons in a closed iPhone Duo's side status column, and
 * takes each press there. `drawn` while the shell draws them, so the header leaves them out;
 * `startNewChat` asks the shell to start one once the chat has settled its leave.
 */
export function useSessionHeaderRail(
  header: Omit<BridgeHeaderRail, 'owner'>,
  onPress: (button: BridgeHeaderRailButton, anchor?: BridgeHeaderRailAnchor) => void
): { drawn: boolean; startNewChat: () => void } {
  const client = usePageBridgeClientIfPresent()
  const [owner] = useState(() => `header-${(nextOwner += 1)}`)
  const [focused, setFocused] = useState(false)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, [])
  )
  const [claimed, setClaimed] = useState(false)
  const { back, menu, tabCount, needYou, sidebarOpen, bots } = header
  // Whole state on every change, as the key rail's claim is, so a dropped frame cannot stick.
  useEffect(() => {
    if (client && focused) {
      holder = owner
      setClaimed(
        client.notifyHeaderRail({ owner, back, menu, tabCount, needYou, sidebarOpen, bots })
      )
    }
  }, [client, focused, owner, back, menu, tabCount, needYou, sidebarOpen, bots])
  useEffect(() => {
    if (!client || !focused) {
      return undefined
    }
    return () => {
      setClaimed(false)
      if (holder === owner) {
        holder = null
        client.notifyHeaderRail(null)
      }
    }
  }, [client, focused, owner])
  const pressRef = useRef(onPress)
  useLayoutEffect(() => {
    pressRef.current = onPress
  }, [onPress])
  // A press drawn from another header's claim (one in flight across a switch) is not this one's.
  useEffect(
    () =>
      onPageHeaderRailPress((press) => {
        if (press.owner === owner && holder === owner) {
          pressRef.current(press.button, press.anchor)
        }
      }),
    [owner]
  )
  const startNewChat = useCallback(() => {
    client?.notifyHeaderRailNewChat()
  }, [client])
  return { drawn: usePageGeometry().headerRail === true && claimed && focused, startNewChat }
}
