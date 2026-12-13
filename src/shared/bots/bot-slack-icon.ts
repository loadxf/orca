// A mascot reaches Slack as a 512 px PNG its host draws from today's art on its tile color, kept in the bot's
// host's app data under a name that says which look it shows, so a stale one is never sent for a newer look.
import { parseBotAvatar, type BotMascotId } from '../bot-avatar'
import type { Bot } from '../bot-types'
import { botMascotTile } from './bot-avatar-color'

// Bump when the mascot artwork or its drawing changes. v1 and v2 named the retired mascots' looks.
const SLACK_ICON_ART_VERSION = 'v3'

// As BotAvatarColorSchema takes it.
const COLOR = /^#[0-9a-f]{6}$/
const SLACK_ICON_FILE = /^v\d+(?:-[A-Za-z0-9]+)+\.png$/

type LookedBot = Pick<Bot, 'avatar' | 'avatarColor'>

/** What a mascot's icon shows: the mascot on its tile, and the file-name-safe look that names it. */
export type BotSlackIconArt = { look: string; mascot: BotMascotId; tile: string }

/** The icon a bot's picture needs; null when the picture is not a mascot. */
export function botSlackIconArt(bot: LookedBot): BotSlackIconArt | null {
  const parsed = parseBotAvatar(bot.avatar)
  if (parsed?.kind !== 'mascot') {
    return null
  }
  // A plain check, not the schema: this runs per bot on each of the host's avatar passes.
  const color =
    typeof bot.avatarColor === 'string' && COLOR.test(bot.avatarColor) ? bot.avatarColor : null
  const tile = botMascotTile(parsed.id, color)
  return {
    look: [SLACK_ICON_ART_VERSION, parsed.id, tile.slice(1)].join('-'),
    mascot: parsed.id,
    tile
  }
}

/** The look a drawn icon must show; null when the picture is not a mascot. */
export function botSlackIconLook(bot: LookedBot): string | null {
  return botSlackIconArt(bot)?.look ?? null
}

export function botSlackIconFile(look: string): string {
  return `${look}.png`
}

/** A drawn icon's file name, as Orca writes them; anything else in the folder is left alone. */
export function isBotSlackIconFile(name: string): boolean {
  return SLACK_ICON_FILE.test(name)
}
