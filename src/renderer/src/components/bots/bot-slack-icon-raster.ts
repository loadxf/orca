// A mascot's look drawn once as the 512 px PNG its bot's Slack app shows, layered as the in-app picture is:
// its tile color, on a dark one the light rim, then the portrait.
import { encodeBase64Bytes } from '@/lib/base64-bytes'
import { BOT_AVATAR_SIZE, type BotMascotId } from '../../../../shared/bot-avatar'
import {
  DEFAULT_BOT_AVATAR_COLOR,
  isDarkBotAvatarColor
} from '../../../../shared/bots/bot-avatar-color'
import { BOT_MASCOT_RIM_URLS, BOT_MASCOT_URLS } from './bot-mascots'

async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image(BOT_AVATAR_SIZE, BOT_AVATAR_SIZE)
  image.src = src
  await image.decode()
  return image
}

/** Base64 PNG of the look; null when the canvas can't encode it. */
export async function drawBotSlackIcon(
  id: BotMascotId,
  color: string | null
): Promise<string | null> {
  const tile = color ?? DEFAULT_BOT_AVATAR_COLOR
  const [rim, portrait] = await Promise.all([
    isDarkBotAvatarColor(tile) ? loadImage(BOT_MASCOT_RIM_URLS[id]) : null,
    loadImage(BOT_MASCOT_URLS[id])
  ])
  const canvas = document.createElement('canvas')
  canvas.width = BOT_AVATAR_SIZE
  canvas.height = BOT_AVATAR_SIZE
  try {
    const context = canvas.getContext('2d')
    if (!context) {
      return null
    }
    context.imageSmoothingQuality = 'high'
    context.fillStyle = tile
    context.fillRect(0, 0, BOT_AVATAR_SIZE, BOT_AVATAR_SIZE)
    if (rim) {
      context.drawImage(rim, 0, 0, BOT_AVATAR_SIZE, BOT_AVATAR_SIZE)
    }
    context.drawImage(portrait, 0, 0, BOT_AVATAR_SIZE, BOT_AVATAR_SIZE)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) {
      return null
    }
    return encodeBase64Bytes(new Uint8Array(await blob.arrayBuffer()))
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}
