// A mascot's tile color: one of the picker's swatches, or any color the owner picks.
import * as z from 'zod'
import type { BotMascotId } from '../bot-avatar'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** Sky blue: the picker's first swatch, and the band behind a picture with no tile. */
export const DEFAULT_BOT_AVATAR_COLOR = '#b3dbf4'

/** Each mascot's own tile, from its art's manifest, shown while its bot has no color of its own. */
export const BOT_MASCOT_SWATCHES: Readonly<Record<BotMascotId, string>> = {
  F01: '#fef3c7',
  F02: '#ffe4e6',
  F03: '#dbeafe',
  F04: '#fee2e2',
  F05: '#f3e8d2',
  F06: '#ede9fe',
  F07: '#fce7f3',
  F08: '#dcfce7',
  F09: '#ffedd5',
  F10: '#e2e8f0',
  F11: '#f3e8ff',
  F12: '#ccfbf1',
  F13: '#e0e7ff',
  F14: '#e2e8f0',
  F15: '#fef3c7',
  F16: '#cfe8fa'
}

/** The tile a mascot is drawn on: its bot's own color, else the mascot's swatch. */
export function botMascotTile(id: BotMascotId, color: string | null | undefined): string {
  return color ?? BOT_MASCOT_SWATCHES[id]
}

/** The picker's swatches, the default first. */
export const BOT_AVATAR_COLORS = [
  DEFAULT_BOT_AVATAR_COLOR,
  '#ffffff',
  '#c9b8e8',
  '#f4c4cf',
  '#f8cfa8',
  '#f6e3a1',
  '#c5dfb5',
  '#b5e3d8',
  '#8fa3b8',
  '#3a3f4b',
  '#1f2126'
] as const

export const BotAvatarColorSchema = lazyZodSchema(() => z.string().regex(/^#[0-9a-f]{6}$/))

function channel(hex: string): number {
  const c = Number.parseInt(hex, 16) / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Dark enough that a dark mascot would sink into it, so the mascot gets a light rim. */
export function isDarkBotAvatarColor(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => channel(color.slice(i, i + 2)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18
}
