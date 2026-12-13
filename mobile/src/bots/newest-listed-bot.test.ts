import { describe, expect, it } from 'vitest'
import { mobileBotAvatarSource } from './host-bot-row-facts'
import { phoneBotSchema } from './host-bots-operations'
import { newestListedBot, publishHostBot, publishHostBots } from './host-bot-store'

const BOT = {
  id: 'bot-foreman',
  name: 'Foreman',
  folder: 'foreman',
  folderWorkspaceId: 'fw-1',
  avatar: null,
  paused: false,
  agent: 'claude',
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null
}

describe('newestListedBot', () => {
  it("draws a list row's held copy with the picture its later edit reply chose", () => {
    // Recents and Home hold the record from their own read, taken before the picture was chosen.
    const heldByRecents = { id: BOT.id, name: BOT.name, avatar: null, avatarColor: null }
    expect(mobileBotAvatarSource(newestListedBot(heldByRecents))).toEqual({
      kind: 'text',
      text: 'F'
    })

    publishHostBots('host-1', { bots: [phoneBotSchema.parse(BOT)], hideBotCreated: false })
    publishHostBot(
      'host-1',
      phoneBotSchema.parse({ ...BOT, avatar: 'mascot:F05', avatarColor: '#3d5a80' })
    )

    expect(mobileBotAvatarSource(newestListedBot(heldByRecents))).toEqual({
      kind: 'mascot',
      id: 'F05',
      color: '#3d5a80'
    })
  })
})
