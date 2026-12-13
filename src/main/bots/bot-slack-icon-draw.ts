// The host draws a mascot's Slack icon itself, as the app draws its tile: the tile color, the light rim on a
// dark tile, then the transparent portrait. A headless host or one no window is open on draws it the same.
import { access, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type { BotMascotId } from '../../shared/bot-avatar'
import { isDarkBotAvatarColor } from '../../shared/bots/bot-avatar-color'
import { decodePng, encodeRgbPng, type RgbaImage } from './bot-slack-icon-png'

const ART_DIR_NAME = 'bot-slack-icons'
/** What Slack is sent: a square PNG at the connector's smallest size. */
export const BOT_SLACK_ICON_SIZE = 512

// Each mascot's art as 512 px palette PNGs, `<id>.png` and `<id>-rim.png`: an installed app's resources,
// orcad's app root, or the checkout's resources/ in development.
function candidateArtDirs(): string[] {
  const candidates: string[] = []
  if (process.resourcesPath) {
    candidates.push(join(process.resourcesPath, ART_DIR_NAME))
  }
  if (hasAppEnvironment() && getAppEnvironment().isPackaged()) {
    candidates.push(join(getAppEnvironment().getAppPath(), ART_DIR_NAME))
    return candidates
  }
  for (const root of [
    hasAppEnvironment() ? getAppEnvironment().getAppPath() : null,
    process.cwd()
  ]) {
    if (root) {
      candidates.push(join(root, 'resources', ART_DIR_NAME))
    }
  }
  return candidates
}

// The folder found for each candidate list, so each icon after the first skips the search.
const found = new Map<string, string>()

async function artDir(candidates: readonly string[]): Promise<string> {
  const key = candidates.join('\0')
  const known = found.get(key)
  if (known) {
    return known
  }
  for (const dir of candidates) {
    try {
      await access(join(dir, 'F01.png'))
      found.set(key, dir)
      return dir
    } catch (error) {
      // Absent here, so the next candidate may have it; any other failure is the real one.
      const code = error instanceof Error && 'code' in error ? error.code : null
      if (code !== 'ENOENT' && code !== 'ENOTDIR') {
        throw error
      }
    }
  }
  throw new Error(`No mascot art for Slack icons in ${candidates.join(', ')}`)
}

async function layer(dir: string, file: string): Promise<RgbaImage> {
  const image = await decodePng(await readFile(join(dir, file)))
  if (image.width !== BOT_SLACK_ICON_SIZE || image.height !== BOT_SLACK_ICON_SIZE) {
    throw new Error(
      `${file} is ${String(image.width)}x${String(image.height)}, not ${String(BOT_SLACK_ICON_SIZE)} px`
    )
  }
  return image
}

// Straight alpha over an opaque RGB canvas.
function over(canvas: Uint8Array, image: RgbaImage): void {
  const { rgba } = image
  for (let i = 0, o = 0; i < rgba.length; i += 4, o += 3) {
    const a = rgba[i + 3] ?? 0
    if (a === 0) {
      continue
    }
    for (let c = 0; c < 3; c++) {
      canvas[o + c] = ((rgba[i + c] ?? 0) * a + (canvas[o + c] ?? 0) * (255 - a) + 127) / 255
    }
  }
}

/** The mascot on `tile` (#rrggbb) as the 512 px PNG Slack is sent; the same inputs give the same bytes. */
export async function drawBotSlackIcon(
  mascot: BotMascotId,
  tile: string,
  candidates: readonly string[] = candidateArtDirs()
): Promise<Buffer> {
  const dir = await artDir(candidates)
  const [rim, portrait] = await Promise.all([
    isDarkBotAvatarColor(tile) ? layer(dir, `${mascot}-rim.png`) : null,
    layer(dir, `${mascot}.png`)
  ])
  const canvas = new Uint8Array(BOT_SLACK_ICON_SIZE * BOT_SLACK_ICON_SIZE * 3)
  const fill = [1, 3, 5].map((at) => Number.parseInt(tile.slice(at, at + 2), 16))
  for (let o = 0; o < canvas.length; o += 3) {
    canvas[o] = fill[0] ?? 0
    canvas[o + 1] = fill[1] ?? 0
    canvas[o + 2] = fill[2] ?? 0
  }
  if (rim) {
    over(canvas, rim)
  }
  over(canvas, portrait)
  return encodeRgbPng(BOT_SLACK_ICON_SIZE, BOT_SLACK_ICON_SIZE, canvas)
}
