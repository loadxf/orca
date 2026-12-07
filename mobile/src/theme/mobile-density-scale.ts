/** How roomy rows and lists are; text size is its own setting. */
export type MobileDensity = 'compact' | 'normal' | 'comfortable'

// Per device, like chat text size; an open chat page reads the app's copy.
export const MOBILE_DENSITY_KEY = 'orca:uiDensity'

const DENSITY_SCALE: Record<MobileDensity, number> = { compact: 0.75, normal: 1, comfortable: 1.25 }
// Two of Material's 4 pt density steps each way.
const DENSITY_ROW_STEP: Record<MobileDensity, number> = { compact: -8, normal: 0, comfortable: 8 }
const TOUCH_TARGET = 44

let currentDensity: MobileDensity = 'normal'
// The density a style factory is being built for, which can differ from the current one.
let buildingDensity: MobileDensity | null = null
const densityListeners = new Set<() => void>()

export function parseMobileDensity(raw: unknown): MobileDensity {
  return raw === 'compact' || raw === 'comfortable' ? raw : 'normal'
}

export function getMobileDensity(): MobileDensity {
  return currentDensity
}

export function applyMobileDensity(density: MobileDensity): void {
  if (density === currentDensity) {
    return
  }
  currentDensity = density
  for (const listener of densityListeners) {
    listener()
  }
}

export function subscribeMobileDensity(listener: () => void): () => void {
  densityListeners.add(listener)
  return () => {
    densityListeners.delete(listener)
  }
}

/** Runs a style factory with dense() and denseRow() reading `density`. */
export function buildAtDensity<T>(density: MobileDensity, build: () => T): T {
  const held = buildingDensity
  buildingDensity = density
  try {
    return build()
  } finally {
    buildingDensity = held
  }
}

/** Vertical padding or gap in a list at the reader's density, for themedStyleSheet factories; side insets stay. */
export function dense(base: number): number {
  return Math.round(base * DENSITY_SCALE[buildingDensity ?? currentDensity])
}

/** A row's minimum height at the reader's density, never under the 44 pt touch target. */
export function denseRow(base: number): number {
  const step = DENSITY_ROW_STEP[buildingDensity ?? currentDensity]
  return Math.max(Math.min(base, TOUCH_TARGET), base + step)
}
