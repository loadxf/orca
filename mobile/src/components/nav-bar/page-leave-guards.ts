import { useContext, useEffect, useLayoutEffect, useState } from 'react'
// The context itself, not useIsFocused: a guard outside a screen has none and must not throw.
import { IsFocusedContext } from 'expo-router/build/react-navigation/core/useIsFocused'

/**
 * Settles a leave before New chat takes the page away. True when it took the leave over: it calls
 * `proceed` once settled (a discard, a stopped dictation) or never (the user stays); false lets
 * New chat go at once.
 */
export type PageLeaveGuard = (proceed: () => void) => boolean

const leaveGuards: { current: PageLeaveGuard }[] = []
const letGo: PageLeaveGuard = () => false

/** While its screen is focused and `guard` is set, New chat from a side column asks it first. */
export function usePageLeaveGuard(guard: PageLeaveGuard | null): void {
  const focused = useContext(IsFocusedContext) === true
  const [slot] = useState(() => ({ current: guard ?? letGo }))
  useLayoutEffect(() => {
    slot.current = guard ?? letGo
  })
  const active = guard !== null && focused
  useEffect(() => {
    if (!active) {
      return undefined
    }
    leaveGuards.push(slot)
    return () => {
      leaveGuards.splice(leaveGuards.indexOf(slot), 1)
    }
  }, [active, slot])
}

/** Starts the leave through the focused screen's newest guard, or at once without one. */
export function leavePageThroughGuards(proceed: () => void): void {
  const guard = leaveGuards.at(-1)
  if (!guard?.current(proceed)) {
    proceed()
  }
}
