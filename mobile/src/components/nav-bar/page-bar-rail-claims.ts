import type { BridgePageBar } from '../../mobile-web-shell/bridge/native-capabilities/bridge-page-bar-rail'

/**
 * A page's bars that want the side column: the one mounted last holds it, as a sub-page's bar opened
 * over its screen's does, and the shell is told only of that one. When it lets go, the bar under it
 * takes the column again; an update from a bar underneath waits until it is on top.
 */
export function createPageBarRailClaims(post: (owner: string, bar: BridgePageBar | null) => void) {
  const claims = new Map<string, { mounted: number; bar: BridgePageBar }>()
  const listeners = new Set<() => void>()
  const top = (): string | null => {
    let holder: string | null = null
    let latest = -Infinity
    for (const [owner, claim] of claims) {
      if (claim.mounted > latest) {
        latest = claim.mounted
        holder = owner
      }
    }
    return holder
  }
  const settle = (before: string | null) => {
    if (top() !== before) {
      for (const listener of listeners) {
        listener()
      }
    }
  }
  return {
    /** `mounted` orders bars by when they mounted, so an update never lifts a bar over a newer one. */
    claim: (owner: string, mounted: number, bar: BridgePageBar) => {
      const before = top()
      claims.set(owner, { mounted, bar })
      if (top() === owner) {
        post(owner, bar)
      }
      settle(before)
    },
    release: (owner: string) => {
      const before = top()
      if (!claims.delete(owner)) {
        return
      }
      if (before === owner) {
        const next = top()
        const nextClaim = next === null ? undefined : claims.get(next)
        if (next !== null && nextClaim) {
          post(next, nextClaim.bar)
        } else {
          post(owner, null)
        }
      }
      settle(before)
    },
    top,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}

export type PageBarRailClaims = ReturnType<typeof createPageBarRailClaims>
