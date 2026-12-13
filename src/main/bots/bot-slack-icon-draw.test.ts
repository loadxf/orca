import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOT_MASCOT_IDS } from '../../shared/bot-avatar'
import { BOT_MASCOT_SWATCHES } from '../../shared/bots/bot-avatar-color'
import { BOT_SLACK_ICON_SIZE, drawBotSlackIcon } from './bot-slack-icon-draw'
import { decodePng, encodeRgbPng } from './bot-slack-icon-png'

const ART = join(process.cwd(), 'resources', 'bot-slack-icons')

function pixel(rgba: Uint8Array, at: number): string {
  return `#${[0, 1, 2].map((c) => (rgba[at * 4 + c] ?? 0).toString(16).padStart(2, '0')).join('')}`
}

describe('bot Slack icon PNG codec', () => {
  it('reads back exactly the RGB pixels it wrote, opaque', async () => {
    const rgb = Uint8Array.from({ length: 5 * 3 * 3 }, (_, i) => (i * 37 + 11) & 0xff)
    const image = await decodePng(await encodeRgbPng(5, 3, rgb))
    expect(image).toMatchObject({ width: 5, height: 3 })
    expect(Array.from(image.rgba).filter((_, i) => i % 4 !== 3)).toEqual(Array.from(rgb))
    expect(
      Array.from(image.rgba)
        .filter((_, i) => i % 4 === 3)
        .every((a) => a === 255)
    ).toBe(true)
  })

  it('reads every shipped mascot and rim as a 512 px cutout', async () => {
    for (const id of BOT_MASCOT_IDS) {
      for (const file of [`${id}.png`, `${id}-rim.png`]) {
        const { width, height, rgba } = await decodePng(await readFile(join(ART, file)))
        expect([file, width, height]).toEqual([file, 512, 512])
        let clear = false
        let solid = 0
        // A loop, not a spread: 262,144 alphas overflow the call stack under some runners.
        for (let i = 3; i < rgba.length; i += 4) {
          clear ||= rgba[i] === 0
          solid = Math.max(solid, rgba[i])
        }
        // Clear around the figure, near-solid on it (the rims are drawn at about 90%).
        expect([file, clear, solid > 200]).toEqual([file, true, true])
      }
    }
  })
})

describe('drawBotSlackIcon', () => {
  it('draws the same bytes for the same mascot and tile, on that tile', async () => {
    const tile = BOT_MASCOT_SWATCHES.F03
    const png = await drawBotSlackIcon('F03', tile, [ART])
    expect(png.equals(await drawBotSlackIcon('F03', tile, [ART]))).toBe(true)
    const { width, rgba } = await decodePng(png)
    expect(width).toBe(BOT_SLACK_ICON_SIZE)
    expect(pixel(rgba, 0)).toBe('#dbeafe')
    const override = await decodePng(await drawBotSlackIcon('F03', '#f4c4cf', [ART]))
    expect(pixel(override.rgba, 0)).toBe('#f4c4cf')
  })

  it('rims the mascot on a tile darker than relative luminance 0.18, and only then', async () => {
    const rim = await decodePng(await readFile(join(ART, 'F14-rim.png')))
    const portrait = await decodePng(await readFile(join(ART, 'F14.png')))
    // A pixel the rim covers nearly solidly and the portrait not at all.
    let at = -1
    for (let i = 0; i < BOT_SLACK_ICON_SIZE * BOT_SLACK_ICON_SIZE && at < 0; i++) {
      if ((rim.rgba[i * 4 + 3] ?? 0) > 200 && portrait.rgba[i * 4 + 3] === 0) {
        at = i
      }
    }
    expect(at).toBeGreaterThanOrEqual(0)
    // #757575 is 0.1779 and #767676 0.1812.
    const dark = await decodePng(await drawBotSlackIcon('F14', '#757575', [ART]))
    const light = await decodePng(await drawBotSlackIcon('F14', '#767676', [ART]))
    // The rim is light, so where it is drawn every channel rises well above the tile's 0x75.
    expect(Array.from(dark.rgba.subarray(at * 4, at * 4 + 3)).every((c) => c > 0xb5)).toBe(true)
    expect(pixel(light.rgba, at)).toBe('#767676')
  })

  it('throws, naming where it looked, when the art is missing', async () => {
    const nowhere = join(process.cwd(), 'resources', 'no-such-art')
    await expect(drawBotSlackIcon('F01', '#ffffff', [nowhere])).rejects.toThrow(nowhere)
  })
})
