/** How roomy rows and lists are; text size and UI zoom are separate settings. */
export type UiDensity = 'compact' | 'normal' | 'comfortable'

export type UiDensitySettings = {
  /** Absent means normal, so an older profile looks exactly as before. */
  uiDensity?: UiDensity
}

export function normalizeUiDensity(value: unknown): UiDensity {
  return value === 'compact' || value === 'comfortable' ? value : 'normal'
}

/** Multiplies spacing: Material's 4px step on a 32px row each way. */
export const UI_DENSITY_SCALE: Record<UiDensity, number> = {
  compact: 0.875,
  normal: 1,
  comfortable: 1.125
}
