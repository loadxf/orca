import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { makeTestBot } from '../../shared/bots/bot.test-fixture'
import { localBotHomeFilesystem } from './bot-home'
import { drawBotSlackIcon } from './bot-slack-icon-draw'
import { decodePng } from './bot-slack-icon-png'
import { BotSlackIcons, readBotSlackIcon } from './bot-slack-icon-store'

let root: string | null = null

afterEach(async () => {
  if (root) {
    await rm(root, { recursive: true, force: true })
  }
})

it('draws a mascot icon on its own swatch when none is kept, keeps it, and draws it once', async () => {
  root = await mkdtemp(join(tmpdir(), 'bot-slack-icons-'))
  const folder = root
  const bot = makeTestBot({ id: 'bot-1', avatar: 'mascot:F05', avatarColor: null })
  let enabled = true
  let draws = 0
  const icons = new BotSlackIcons({
    filesystem: localBotHomeFilesystem,
    root: () => folder,
    bot: () => bot,
    enabled: () => enabled,
    serialize: (work) => work(),
    draw: (mascot, tile) => {
      draws += 1
      return drawBotSlackIcon(mascot, tile, [join(process.cwd(), 'resources', 'bot-slack-icons')])
    }
  })

  enabled = false
  expect(await icons.read(bot.id)).toBeNull()
  expect(draws).toBe(0)

  enabled = true
  const first = await icons.read(bot.id)
  expect(first?.look).toBe('v3-F05-f3e8d2')
  const { rgba } = await decodePng(first!.png)
  expect(Array.from(rgba.subarray(0, 3))).toEqual([0xf3, 0xe8, 0xd2])
  expect(
    (await readBotSlackIcon(localBotHomeFilesystem, folder, bot))?.png.equals(first!.png)
  ).toBe(true)
  expect((await icons.read(bot.id))?.png.equals(first!.png)).toBe(true)
  expect(draws).toBe(1)
})
