import { describe, expect, it } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { ForkStore } from '../fork-store/fork-store'
import { giveAssistantDefaultPicture } from './assistant-default-picture'

function pictureHost() {
  const written: string[] = []
  return {
    written,
    bots: {
      list: () => [],
      generationRevision: async () => ({ revision: 2 }),
      setAvatarImage: async (botId: string): Promise<Bot> => {
        written.push(botId)
        if (botId === 'raced') {
          throw new Error('bot_avatar_changed')
        }
        return assistant(botId, 'upload:10ed1efd17bc91c8')
      }
    },
    readDefaultPicture: async () => new Uint8Array([1])
  }
}

function assistant(id: string, avatar: string | null): Bot {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the picture rule reads only id and avatar.
  return { id, name: 'Willy', avatar } as Bot
}

describe('the assistant default picture', () => {
  it('is given once, so a picture picked afterwards stays', async () => {
    const store = ForkStore.inMemory()
    const host = pictureHost()
    await giveAssistantDefaultPicture(host, store, assistant('willy', 'mascot:F14'))
    const repicked = await giveAssistantDefaultPicture(
      host,
      store,
      assistant('willy', 'mascot:F15')
    )
    expect(host.written).toEqual(['willy'])
    expect(repicked.avatar).toBe('mascot:F15')
  })

  it('keeps a manual upload even if it is the old mark', async () => {
    const store = ForkStore.inMemory()
    const host = pictureHost()
    const kept = await giveAssistantDefaultPicture(host, store, {
      ...assistant('willy', 'upload:acb9f6c7f5a03548'),
      avatarRevision: 1
    })
    expect(host.written).toEqual([])
    expect(kept.avatar).toBe('upload:acb9f6c7f5a03548')
  })

  it('leaves a picture the owner set while it was being written', async () => {
    const store = ForkStore.inMemory()
    const host = pictureHost()
    const kept = await giveAssistantDefaultPicture(host, store, assistant('raced', 'mascot:F14'))
    expect(kept.avatar).toBe('mascot:F14')
    await giveAssistantDefaultPicture(host, store, assistant('raced', 'upload:theirs'))
    expect(host.written).toEqual(['raced'])
  })

  it('is given again to an assistant made anew', async () => {
    const store = ForkStore.inMemory()
    const host = pictureHost()
    await giveAssistantDefaultPicture(host, store, assistant('willy', null))
    await giveAssistantDefaultPicture(host, store, assistant('willy-2', null))
    expect(host.written).toEqual(['willy', 'willy-2'])
  })

  it('keeps a newer picture choice even with no seed receipt', async () => {
    const store = ForkStore.inMemory()
    const host = pictureHost()
    const chosen = { ...assistant('willy', 'mascot:F06'), avatarRevision: 2 }
    expect(await giveAssistantDefaultPicture(host, store, chosen)).toEqual(chosen)
    expect(host.written).toEqual([])
  })
})
