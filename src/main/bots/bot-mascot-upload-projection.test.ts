import { describe, expect, it } from 'vitest'
import { BOT_MASCOT_IDS } from '../../shared/bot-avatar'
import { BOT_MASCOT_SWATCHES } from '../../shared/bots/bot-avatar-color'
import { drawBotSlackIcon } from './bot-slack-icon-draw'
import { botMascotTilePng, botsForMascotReader } from './bot-mascot-upload-projection'

const look = (avatar: string | null, avatarColor: string | null = null, avatarRevision = 1) => ({
  avatar,
  avatarColor,
  avatarRevision
})

describe('botsForMascotReader', () => {
  it('lists each mascot a reader does not draw as an upload, and leaves everything else as saved', async () => {
    const saved = [
      look('mascot:F05'),
      look('mascot:F16', null, 3),
      look('upload:10ed1efd17bc91c8'),
      look(null),
      look('🦀')
    ]
    const beforeMascots = await botsForMascotReader(saved, new Set())
    expect(beforeMascots[0]?.avatar).toMatch(/^upload:[0-9a-f]{16}$/)
    expect(beforeMascots[1]?.avatar).toMatch(/^upload:[0-9a-f]{16}$/)
    expect(beforeMascots[0]?.avatar).not.toBe(beforeMascots[1]?.avatar)
    expect(beforeMascots.slice(2)).toEqual(saved.slice(2))
    expect(saved[0]?.avatar).toBe('mascot:F05')

    expect(await botsForMascotReader(saved, new Set(BOT_MASCOT_IDS))).toEqual(saved)
    const beforeF16 = await botsForMascotReader(saved, new Set(BOT_MASCOT_IDS.slice(0, 15)))
    expect(beforeF16[0]).toBe(saved[0])
    expect(beforeF16[1]?.avatar).toBe(beforeMascots[1]?.avatar)
  })

  it('names a new upload when the tile color or the picture revision changes, and only then', async () => {
    const [plain, again, colored, revised] = await botsForMascotReader(
      [
        look('mascot:F05'),
        look('mascot:F05'),
        look('mascot:F05', '#1f2937'),
        look('mascot:F05', null, 2)
      ],
      new Set()
    )
    expect(again?.avatar).toBe(plain?.avatar)
    expect(new Set([plain?.avatar, colored?.avatar, revised?.avatar]).size).toBe(3)
  })
})

describe('botMascotTilePng', () => {
  it('is the mascot drawn on its tile, as Slack is sent it; nothing for other pictures', async () => {
    const swatch = await botMascotTilePng(look('mascot:F05'))
    expect(swatch?.equals(await drawBotSlackIcon('F05', BOT_MASCOT_SWATCHES.F05))).toBe(true)
    const dark = await botMascotTilePng(look('mascot:F16', '#1f2937'))
    expect(dark?.equals(await drawBotSlackIcon('F16', '#1f2937'))).toBe(true)
    expect(await botMascotTilePng(look('upload:10ed1efd17bc91c8'))).toBeNull()
    expect(await botMascotTilePng(look(null))).toBeNull()
  })
})
