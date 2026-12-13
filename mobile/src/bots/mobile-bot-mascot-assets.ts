import type { ImageSourcePropType } from 'react-native'
import type { BotMascotId } from '../../../src/shared/bot-avatar'

// The mascot portraits at 256 px, like their rims: mobile draws them at most 88 pt, so desktop's 512 px set
// would only add page bytes. Literal paths, which the bundler follows; read on use, so code that never draws a bot
// never loads one.
export function mobileBotMascotAsset(id: BotMascotId): ImageSourcePropType {
  switch (id) {
    case 'F01':
      return require('../../assets/bot-mascots/F01.webp')
    case 'F02':
      return require('../../assets/bot-mascots/F02.webp')
    case 'F03':
      return require('../../assets/bot-mascots/F03.webp')
    case 'F04':
      return require('../../assets/bot-mascots/F04.webp')
    case 'F05':
      return require('../../assets/bot-mascots/F05.webp')
    case 'F06':
      return require('../../assets/bot-mascots/F06.webp')
    case 'F07':
      return require('../../assets/bot-mascots/F07.webp')
    case 'F08':
      return require('../../assets/bot-mascots/F08.webp')
    case 'F09':
      return require('../../assets/bot-mascots/F09.webp')
    case 'F10':
      return require('../../assets/bot-mascots/F10.webp')
    case 'F11':
      return require('../../assets/bot-mascots/F11.webp')
    case 'F12':
      return require('../../assets/bot-mascots/F12.webp')
    case 'F13':
      return require('../../assets/bot-mascots/F13.webp')
    case 'F14':
      return require('../../assets/bot-mascots/F14.webp')
    case 'F15':
      return require('../../assets/bot-mascots/F15.webp')
    case 'F16':
      return require('../../assets/bot-mascots/F16.webp')
  }
}

/** The mascot's light rim alone, drawn under it on a dark tile so a dark mascot doesn't sink into it. */
export function mobileBotMascotRimAsset(id: BotMascotId): ImageSourcePropType {
  switch (id) {
    case 'F01':
      return require('../../assets/bot-mascots/F01-rim.webp')
    case 'F02':
      return require('../../assets/bot-mascots/F02-rim.webp')
    case 'F03':
      return require('../../assets/bot-mascots/F03-rim.webp')
    case 'F04':
      return require('../../assets/bot-mascots/F04-rim.webp')
    case 'F05':
      return require('../../assets/bot-mascots/F05-rim.webp')
    case 'F06':
      return require('../../assets/bot-mascots/F06-rim.webp')
    case 'F07':
      return require('../../assets/bot-mascots/F07-rim.webp')
    case 'F08':
      return require('../../assets/bot-mascots/F08-rim.webp')
    case 'F09':
      return require('../../assets/bot-mascots/F09-rim.webp')
    case 'F10':
      return require('../../assets/bot-mascots/F10-rim.webp')
    case 'F11':
      return require('../../assets/bot-mascots/F11-rim.webp')
    case 'F12':
      return require('../../assets/bot-mascots/F12-rim.webp')
    case 'F13':
      return require('../../assets/bot-mascots/F13-rim.webp')
    case 'F14':
      return require('../../assets/bot-mascots/F14-rim.webp')
    case 'F15':
      return require('../../assets/bot-mascots/F15-rim.webp')
    case 'F16':
      return require('../../assets/bot-mascots/F16-rim.webp')
  }
}
