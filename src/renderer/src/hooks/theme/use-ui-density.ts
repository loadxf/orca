import { useEffect } from 'react'
import {
  normalizeUiDensity,
  UI_DENSITY_SCALE
} from '../../../../shared/app-lifecycle/appearance/ui-density'

// main.css and the chat root scale their spacing off these.
export function useUiDensity(setting: unknown): void {
  const density = normalizeUiDensity(setting)
  useEffect(() => {
    const root = document.documentElement
    if (density === 'normal') {
      delete root.dataset.density
      root.style.removeProperty('--density-scale')
    } else {
      root.dataset.density = density
      root.style.setProperty('--density-scale', String(UI_DENSITY_SCALE[density]))
    }
  }, [density])
}
