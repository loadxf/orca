import type {
  BridgeHeaderRail,
  BridgeHeaderRailAnchor,
  BridgeHeaderRailButton
} from '../mobile-web-shell/bridge/native-capabilities/bridge-header-rail'

const noNewChat = () => {}

// The chat only runs in the page; the native app draws its column from the page's claim.
export function useSessionHeaderRail(
  _header: Omit<BridgeHeaderRail, 'owner'>,
  _onPress: (button: BridgeHeaderRailButton, anchor?: BridgeHeaderRailAnchor) => void
): { drawn: boolean; startNewChat: () => void } {
  return { drawn: false, startNewChat: noNewChat }
}
