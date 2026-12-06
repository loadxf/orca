import type { BridgeHeaderRail } from '../native-capabilities/bridge-header-rail'

/** Holds the page's header-rail claim, so a new `init` (a rebuilt shell, a reloaded session) gets it again. */
export function createBridgeClientHeaderRail(post: (header: BridgeHeaderRail | null) => boolean) {
  let held: BridgeHeaderRail | null = null
  return {
    publish: (header: BridgeHeaderRail | null) => {
      held = header
      return post(header)
    },
    reassert: () => {
      if (held !== null) {
        post(held)
      }
    }
  }
}
