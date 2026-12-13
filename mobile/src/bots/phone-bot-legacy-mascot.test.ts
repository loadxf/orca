import { describe, expect, it } from 'vitest'
import { mobileBotAvatarSource } from './host-bot-row-facts'
import { phoneBotSchema } from './host-bots-operations'

const BOT = {
  id: 'b1',
  name: 'Perf',
  folder: 'perf',
  folderWorkspaceId: 'fw-1',
  avatar: 'mascot:F01',
  paused: false,
  agent: 'claude',
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null
}

describe('phoneBotSchema', () => {
  it("draws an older host's retired mascot as its stand-in, its old outfit ignored", () => {
    const bot = phoneBotSchema.parse({
      ...BOT,
      avatar: 'mascot:D1',
      avatarColor: '#1f2126',
      avatarOutfit: 'tie'
    })
    expect(bot.avatar).toBe('mascot:F07')
    expect(mobileBotAvatarSource(bot)).toEqual({ kind: 'mascot', id: 'F07', color: '#1f2126' })
  })
})
