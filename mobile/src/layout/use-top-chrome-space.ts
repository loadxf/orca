import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, useWindowDimensions, type HostInstance } from 'react-native'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ReservedRect } from '../../modules/orca-reserved-regions/src'
import { useTopChromeOcclusions } from './reserved-regions'
import { topChromeSpace, topChromeSpaceAcross } from './top-chrome-space'

/** `acrossArea`: the header spans only part of the screen area, as a sidebar's or a drawer's does. */
export function useTopChromeSpace(options?: { acrossArea?: boolean }) {
  const ref = useRef<HostInstance>(null)
  const [frame, setFrame] = useState<ReservedRect | null>(null)
  const dimensions = useWindowDimensions()
  const { top } = useSafeAreaInsets()
  // Below `SideSafeArea`, the area screens lay out in, clear of a side status column.
  const area = useSafeAreaFrame()
  const occlusions = useTopChromeOcclusions()
  const onLayout = useCallback(() => {
    const updateFrame = (x: number, y: number, width: number, height: number) => {
      setFrame((current) =>
        current?.x === x && current.y === y && current.width === width && current.height === height
          ? current
          : { x, y, width, height }
      )
    }
    // RN Web's measure excludes screen transitions; native regions use window coordinates.
    if (Platform.OS === 'web') {
      ref.current?.measure((_x, _y, width, height, pageX, pageY) => {
        updateFrame(pageX, pageY, width, height)
      })
    } else {
      ref.current?.measureInWindow(updateFrame)
    }
  }, [])
  useEffect(onLayout, [onLayout, top, occlusions, dimensions.width, dimensions.height])
  const space = options?.acrossArea
    ? topChromeSpaceAcross(frame, area, top, occlusions)
    : topChromeSpace(frame, top, occlusions)
  return { ref, onLayout, space }
}
