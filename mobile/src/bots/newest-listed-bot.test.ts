import { describe, expect, it } from 'vitest'
import { mobileBotAvatarSource } from './host-bot-row-facts'
import { phoneBotSchema } from './host-bots-operations'
import {
  hostBotsReadMark,
  newestListedBot,
  publishHostBot,
  publishHostBots
} from './host-bot-store'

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
const listed = (fields: { avatar?: string; avatarColor?: string | null }) =>
  phoneBotSchema.parse({ ...BOT, ...fields })

// The store is module-wide, so each case uses its own host keys.
describe('newestListedBot', () => {
  it("draws a list row's held copy with the picture its later edit reply chose", () => {
    // Recents and Home hold the record from their own read, taken before the picture was chosen.
    const heldByRecents = { id: BOT.id, name: BOT.name, avatar: null, avatarColor: null }
    expect(mobileBotAvatarSource(newestListedBot('edit\nlocal', heldByRecents))).toEqual({
      kind: 'text',
      text: 'F'
    })

    publishHostBots('edit\nlocal', { bots: [listed({})], hideBotCreated: false })
    publishHostBot('edit\nlocal', listed({ avatar: 'mascot:F05', avatarColor: '#3d5a80' }))

    expect(mobileBotAvatarSource(newestListedBot('edit\nlocal', heldByRecents))).toEqual({
      kind: 'mascot',
      id: 'F05',
      color: '#3d5a80'
    })
  })

  it('reads only its own host: a relayed twin listed first, or a same-id bot elsewhere, never wins', () => {
    // A server read through a desktop first, then paired directly; the direct read is the newer one.
    publishHostBots('desk\nruntime:server', {
      bots: [listed({ avatar: 'mascot:F01', avatarColor: '#b3dbf4' })],
      hideBotCreated: false
    })
    publishHostBots('server\nlocal', { bots: [listed({})], hideBotCreated: false })
    publishHostBot('server\nlocal', listed({ avatar: 'mascot:F16', avatarColor: null }))
    const held = { id: BOT.id, name: BOT.name, avatar: null, avatarColor: null }

    expect(mobileBotAvatarSource(newestListedBot('server\nlocal', held))).toEqual({
      kind: 'mascot',
      id: 'F16'
    })
    expect(newestListedBot('other\nlocal', held)).toBe(held)
  })

  it('keeps an edit reply over a list read sent before it, and takes a read sent after it', () => {
    const held = { id: BOT.id, name: BOT.name, avatar: null, avatarColor: null }
    publishHostBots('late\nlocal', { bots: [listed({})], hideBotCreated: false })
    const before = hostBotsReadMark()
    publishHostBot('late\nlocal', listed({ avatar: 'mascot:F05' }))
    publishHostBots('late\nlocal', { bots: [listed({})], hideBotCreated: false }, before)
    expect(newestListedBot('late\nlocal', held).avatar).toBe('mascot:F05')

    const after = hostBotsReadMark()
    publishHostBots(
      'late\nlocal',
      { bots: [listed({ avatar: 'mascot:F16' })], hideBotCreated: false },
      after
    )
    expect(newestListedBot('late\nlocal', held).avatar).toBe('mascot:F16')
  })
})
