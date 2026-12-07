import { useCallback } from 'react'
import type { WorkingMotion } from './use-working-motion'

// Plain CSS animations from the page's stylesheet (MOBILE_WEB_APP_WORKING_MOTION_STYLE): WebKit keeps
// those on the compositor and resumes them after the WebView is hidden, which Web Animations did not.
type Loop = 'spin' | 'pulse' | 'sweep'

// A negative delay puts every ring and pulse on the page clock's phase, like desktop's spinners.
const PHASE_MS: Partial<Record<Loop, number>> = { spin: 1000, pulse: 2000 }

function useLoopRef(active: boolean, loop: Loop): (node: unknown) => void {
  return useCallback(
    (node: unknown) => {
      if (!(node instanceof HTMLElement)) {
        return
      }
      if (!active) {
        delete node.dataset.orcaLoop
        node.style.animationDelay = ''
        return
      }
      // react-native-web re-runs refs on every render; only a fresh loop takes the clock's phase.
      if (node.dataset.orcaLoop === loop) {
        return
      }
      const phase = PHASE_MS[loop]
      node.style.animationDelay = phase === undefined ? '' : `${-(performance.now() % phase)}ms`
      node.dataset.orcaLoop = loop
    },
    [active, loop]
  )
}

export function useWorkingRingRotation(active: boolean): WorkingMotion<never> {
  return { ref: useLoopRef(active, 'spin'), style: undefined }
}

export function useWorkingPulse(active: boolean): WorkingMotion<never> {
  return { ref: useLoopRef(active, 'pulse'), style: undefined }
}

// Percent keyframes follow the segment's own width, so the page needs no layout pass; each reveal
// starts at the left edge, since a shared phase could show a short one only as it exits right.
export function useWorkingSweep(active: boolean): WorkingMotion<never> & { onLayout: undefined } {
  return { ref: useLoopRef(active, 'sweep'), style: undefined, onLayout: undefined }
}
