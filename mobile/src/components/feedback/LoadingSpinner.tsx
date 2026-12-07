import { Animated } from 'react-native'
import { Hourglass, LoaderCircle } from 'lucide-react-native'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { useWorkingRingRotation } from '../motion/use-working-motion'

/** Turns its glyph once a second while mounted, as desktop's SpinnerFrame does; Reduce Motion shows `still`. */
export function SpinnerFrame({
  children,
  still = children
}: {
  children: React.ReactNode
  still?: React.ReactNode
}): React.JSX.Element {
  const reducedMotion = useReduceMotion()
  const ring = useWorkingRingRotation(!reducedMotion)
  return reducedMotion ? (
    <>{still}</>
  ) : (
    <Animated.View ref={ring.ref} style={ring.style}>
      {children}
    </Animated.View>
  )
}

// Match desktop one-second spinner; reduced motion uses distinct working icon so frozen circle does not look stuck.
export function LoadingSpinner({
  size,
  color
}: {
  size: number
  color: string
}): React.JSX.Element {
  return (
    <SpinnerFrame still={<Hourglass size={size} color={color} strokeWidth={2} />}>
      <LoaderCircle size={size} color={color} strokeWidth={2} />
    </SpinnerFrame>
  )
}
