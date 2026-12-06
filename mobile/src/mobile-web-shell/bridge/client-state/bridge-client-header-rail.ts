import type { BridgeHeaderRail } from '../native-capabilities/bridge-header-rail'
import type { BridgePageBar } from '../native-capabilities/bridge-page-bar-rail'

/** Holds the page's header-rail and page-bar claims, so a new `init` (a rebuilt shell, a reloaded session) gets them again. */
export function createBridgeClientHeaderRail(notifications: {
  notifyHeaderRail: (header: BridgeHeaderRail | null) => boolean
  notifyPageBarRail: (owner: string, bar: BridgePageBar | null) => boolean
}) {
  const { notifyHeaderRail: post, notifyPageBarRail: postBar } = notifications
  let held: BridgeHeaderRail | null = null
  let heldBar: { owner: string; bar: BridgePageBar } | null = null
  return {
    publish: (header: BridgeHeaderRail | null) => {
      held = header
      return post(header)
    },
    publishBar: (owner: string, bar: BridgePageBar | null) => {
      if (bar !== null) {
        heldBar = { owner, bar }
      } else if (heldBar?.owner === owner) {
        heldBar = null
      }
      return postBar(owner, bar)
    },
    reassert: () => {
      if (held !== null) {
        post(held)
      }
      if (heldBar !== null) {
        postBar(heldBar.owner, heldBar.bar)
      }
    }
  }
}
