import AsyncStorage from '@react-native-async-storage/async-storage'
import { persistMirrored, subscribeMirroredKey } from '../storage/mirrored-storage-keys'
import {
  applyMobileDensity,
  MOBILE_DENSITY_KEY,
  parseMobileDensity,
  type MobileDensity
} from './mobile-density-scale'

// A choice made while the saved one is still loading wins over the stale read.
let chosenThisLaunch = false
let writes: Promise<void> = Promise.resolve()

// Resolves once the saved density is applied, so the splash covers the first frame.
export function startMobileDensity(): Promise<void> {
  return AsyncStorage.getItem(MOBILE_DENSITY_KEY)
    .then((raw) => {
      if (!chosenThisLaunch) {
        applyMobileDensity(parseMobileDensity(raw))
      }
    })
    .catch(() => undefined)
}

// A pick in an open chat page lands in the app's mirror; the app follows it.
subscribeMirroredKey(MOBILE_DENSITY_KEY, (raw, source) => {
  if (source === 'page') {
    chosenThisLaunch = true
    applyMobileDensity(parseMobileDensity(raw))
  }
})

export function setMobileDensity(density: MobileDensity): Promise<void> {
  chosenThisLaunch = true
  applyMobileDensity(density)
  // Queued, so a slower earlier save cannot land after a newer pick.
  writes = writes
    .then(() => persistMirrored(MOBILE_DENSITY_KEY, density === 'normal' ? null : density))
    .catch((error: unknown) => console.warn('Density could not be saved', error))
  return writes
}
