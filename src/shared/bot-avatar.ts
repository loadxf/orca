// A bot's picture: one of Orca's mascots, an uploaded image kept in its home, or (from before mascots) an emoji.
import { readPngDimensions } from './file-preview/raster-image-dimensions'

export type BotPictureRevision = { revision: number; epoch?: string }

/** The mascots Orca ships, as `mascot:<id>` avatars, in carousel order; ids are never renamed, since bots store them. */
export const BOT_MASCOT_IDS = [
  'F01',
  'F02',
  'F03',
  'F04',
  'F05',
  'F06',
  'F07',
  'F08',
  'F09',
  'F10',
  'F11',
  'F12',
  'F13',
  'F14',
  'F15',
  'F16'
] as const

export type BotMascotId = (typeof BOT_MASCOT_IDS)[number]

/** The first mascot set, retired: each id a saved bot, share, proposal or older client may still carry reads
 *  as the mascot drawn for it now, chosen by likeness and never changed. */
const LEGACY_BOT_MASCOTS: ReadonlyMap<string, BotMascotId> = new Map([
  ['A1', 'F14'],
  ['B1', 'F15'],
  ['D1', 'F07'],
  ['E1', 'F05'],
  ['F1', 'F12'],
  ['G1', 'F02'],
  ['H1', 'F06'],
  ['H2', 'F10'],
  ['I1', 'F08'],
  ['J1', 'F04'],
  ['K2', 'F01'],
  ['L2', 'F09'],
  ['M1', 'F11'],
  ['N1', 'F03'],
  ['O1', 'F01'],
  ['P3', 'F05'],
  ['Q1', 'F03'],
  ['R3', 'F06'],
  ['S2', 'F14'],
  ['T1', 'F13']
])

/** An upload, stored as this file in the bot's home. */
export const BOT_AVATAR_FILE = 'avatar.png'
/** SHA-256 prefix of the bundled Willy PNG, using the same identity as a saved upload. */
export const WILLY_DEFAULT_AVATAR_VERSION = '10ed1efd17bc91c8'
/** Uploads are cropped square to this size: Slack's app icons take 512 to 2000 px. */
export const BOT_AVATAR_SIZE = 512
export const MAX_BOT_AVATAR_SIZE = 2000
export const MAX_BOT_AVATAR_BYTES = 2 * 1024 * 1024

/** A square PNG of 512 to 2000 px and at most 2 MB: what an upload must be. */
export function isBotAvatarImage(png: Uint8Array): boolean {
  const size = readPngDimensions(png)
  return (
    size !== null &&
    size.width === size.height &&
    size.width >= BOT_AVATAR_SIZE &&
    size.width <= MAX_BOT_AVATAR_SIZE &&
    png.byteLength <= MAX_BOT_AVATAR_BYTES
  )
}

/** What a pasted or dropped picture may be before it is cropped: SVG is never read. */
export const BOT_AVATAR_SOURCE_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif'
])
export const MAX_BOT_AVATAR_SOURCE_BYTES = 10 * 1024 * 1024
/** Smaller than this on the short side looks blurry once scaled to 512 px. */
export const MIN_BOT_AVATAR_SOURCE_SIDE = 128

export type ParsedBotAvatar =
  | { kind: 'mascot'; id: BotMascotId }
  /** `version` names the upload's bytes, so a new one is never shown from an old cache. */
  | { kind: 'upload'; version: string }
  | { kind: 'emoji'; emoji: string }

const MASCOT_PREFIX = 'mascot:'
const UPLOAD_PREFIX = 'upload:'

export function isBotMascotId(value: string): value is BotMascotId {
  return BOT_MASCOT_IDS.some((id) => id === value)
}

/** The mascot an id names: a current id, or a retired one's stand-in; null for an id this version doesn't know. */
export function botMascotIdFrom(value: string): BotMascotId | null {
  return isBotMascotId(value) ? value : (LEGACY_BOT_MASCOTS.get(value) ?? null)
}

/** A phone's bots.list params: the mascots it draws, so the host lists them as mascots, not tile uploads. */
export function botListParams(): { mascots: string[] } {
  return { mascots: [...BOT_MASCOT_IDS] }
}

export function mascotAvatar(id: BotMascotId): string {
  return `${MASCOT_PREFIX}${id}`
}

/** A stored or sent avatar with a retired mascot's id replaced by its stand-in's; anything else as it is. */
export function normalizeBotAvatar(value: string | null): string | null {
  if (!value?.startsWith(MASCOT_PREFIX)) {
    return value
  }
  const id = botMascotIdFrom(value.slice(MASCOT_PREFIX.length))
  return id ? mascotAvatar(id) : value
}

export function uploadAvatar(version: string): string {
  return `${UPLOAD_PREFIX}${version}`
}

export function isUploadAvatar(value: string | null): boolean {
  return value?.startsWith(UPLOAD_PREFIX) === true
}

/** Null shows the bot's initial; an unknown mascot id (from a newer Orca) does too. */
export function parseBotAvatar(value: string | null): ParsedBotAvatar | null {
  if (!value) {
    return null
  }
  if (value.startsWith(MASCOT_PREFIX)) {
    const id = botMascotIdFrom(value.slice(MASCOT_PREFIX.length))
    return id ? { kind: 'mascot', id } : null
  }
  if (value.startsWith(UPLOAD_PREFIX)) {
    const version = value.slice(UPLOAD_PREFIX.length)
    return version ? { kind: 'upload', version } : null
  }
  return { kind: 'emoji', emoji: value }
}

/** Any mascot but the current one, so a shuffle always changes the picture. */
export function randomMascotAvatar(current: string | null, random = Math.random): string {
  const shown = parseBotAvatar(current)
  const pool = BOT_MASCOT_IDS.filter((id) => !(shown?.kind === 'mascot' && shown.id === id))
  return mascotAvatar(pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] ?? 'F01')
}

/** What a client may set directly; an upload is set only by sending its image. */
export function isSettableBotAvatar(value: string | null): boolean {
  return !isUploadAvatar(value) && (value === null || parseBotAvatar(value) !== null)
}
