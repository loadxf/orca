// A mascot reaches Slack as a 512 px PNG a window draws from today's art on its tile color, kept in the bot's
// host's app data under a name that says which look it shows, so a stale one is never sent for a newer look.
// Until one is drawn, the host leaves the last drawing.
import { parseBotAvatar } from '../bot-avatar'
import type { Bot } from '../bot-types'
import { DEFAULT_BOT_AVATAR_COLOR } from './bot-avatar-color'

// Bump when the mascot artwork changes.
const SLACK_ICON_ART_VERSION = 'v1'

// As BotAvatarColorSchema takes it.
const COLOR = /^#[0-9a-f]{6}$/
const SLACK_ICON_FILE = /^v\d+(?:-[A-Za-z0-9]+)+\.png$/

type LookedBot = Pick<Bot, 'avatar' | 'avatarColor'>

/** The look a drawn icon must show, as a file-name-safe key; null when the picture is not a mascot. */
export function botSlackIconLook(bot: LookedBot): string | null {
  const parsed = parseBotAvatar(bot.avatar)
  if (parsed?.kind !== 'mascot') {
    return null
  }
  // A plain check, not the schema: this runs per bot on each of the host's avatar passes.
  const color =
    typeof bot.avatarColor === 'string' && COLOR.test(bot.avatarColor) ? bot.avatarColor : null
  const tile = color && color !== DEFAULT_BOT_AVATAR_COLOR ? color.slice(1) : null
  return [SLACK_ICON_ART_VERSION, parsed.id, tile ?? 'plain'].join('-')
}

export function botSlackIconFile(look: string): string {
  return `${look}.png`
}

/** A drawn icon's file name, as Orca writes them; anything else in the folder is left alone. */
export function isBotSlackIconFile(name: string): boolean {
  return SLACK_ICON_FILE.test(name)
}
