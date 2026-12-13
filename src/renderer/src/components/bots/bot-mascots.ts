// The mascot pictures bundled with the app: each a transparent 512 px portrait drawn over the bot's tile
// color, with a 256 px light rim under it on a dark tile. Mobile bundles its own 256 px copies.
import type { BotMascotId } from '../../../../shared/bot-avatar'
import F01 from '../../../../shared/bot-mascots/F01.webp'
import F02 from '../../../../shared/bot-mascots/F02.webp'
import F03 from '../../../../shared/bot-mascots/F03.webp'
import F04 from '../../../../shared/bot-mascots/F04.webp'
import F05 from '../../../../shared/bot-mascots/F05.webp'
import F06 from '../../../../shared/bot-mascots/F06.webp'
import F07 from '../../../../shared/bot-mascots/F07.webp'
import F08 from '../../../../shared/bot-mascots/F08.webp'
import F09 from '../../../../shared/bot-mascots/F09.webp'
import F10 from '../../../../shared/bot-mascots/F10.webp'
import F11 from '../../../../shared/bot-mascots/F11.webp'
import F12 from '../../../../shared/bot-mascots/F12.webp'
import F13 from '../../../../shared/bot-mascots/F13.webp'
import F14 from '../../../../shared/bot-mascots/F14.webp'
import F15 from '../../../../shared/bot-mascots/F15.webp'
import F16 from '../../../../shared/bot-mascots/F16.webp'
import F01Rim from '../../../../shared/bot-mascots/F01-rim.webp'
import F02Rim from '../../../../shared/bot-mascots/F02-rim.webp'
import F03Rim from '../../../../shared/bot-mascots/F03-rim.webp'
import F04Rim from '../../../../shared/bot-mascots/F04-rim.webp'
import F05Rim from '../../../../shared/bot-mascots/F05-rim.webp'
import F06Rim from '../../../../shared/bot-mascots/F06-rim.webp'
import F07Rim from '../../../../shared/bot-mascots/F07-rim.webp'
import F08Rim from '../../../../shared/bot-mascots/F08-rim.webp'
import F09Rim from '../../../../shared/bot-mascots/F09-rim.webp'
import F10Rim from '../../../../shared/bot-mascots/F10-rim.webp'
import F11Rim from '../../../../shared/bot-mascots/F11-rim.webp'
import F12Rim from '../../../../shared/bot-mascots/F12-rim.webp'
import F13Rim from '../../../../shared/bot-mascots/F13-rim.webp'
import F14Rim from '../../../../shared/bot-mascots/F14-rim.webp'
import F15Rim from '../../../../shared/bot-mascots/F15-rim.webp'
import F16Rim from '../../../../shared/bot-mascots/F16-rim.webp'

export const BOT_MASCOT_URLS: Record<BotMascotId, string> = {
  F01,
  F02,
  F03,
  F04,
  F05,
  F06,
  F07,
  F08,
  F09,
  F10,
  F11,
  F12,
  F13,
  F14,
  F15,
  F16
}

export const BOT_MASCOT_RIM_URLS: Record<BotMascotId, string> = {
  F01: F01Rim,
  F02: F02Rim,
  F03: F03Rim,
  F04: F04Rim,
  F05: F05Rim,
  F06: F06Rim,
  F07: F07Rim,
  F08: F08Rim,
  F09: F09Rim,
  F10: F10Rim,
  F11: F11Rim,
  F12: F12Rim,
  F13: F13Rim,
  F14: F14Rim,
  F15: F15Rim,
  F16: F16Rim
}

/** A mascot as a picture draws it: on `color`, or the mascot's own swatch when null. */
export type BotMascotPicture = { id: BotMascotId; color: string | null }
