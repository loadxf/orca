import { describe, expect, it } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { ForkStore } from '../fork-store/fork-store'
import { giveAssistantDefaultPicture } from './assistant-default-picture'

// A bots queue holding one saved record per id; a picture edit bumps the revision, as the controller does.
function pictureHost(saved: Bot[]) {
  const written: string[] = []
  return {
    written,
    saved,
    bots: {
      list: () => saved,
      generationRevision: async () => ({ revision: 0 }),
      update: async (botId: string, edit: Bot | ((bot: Bot) => Partial<Bot> | null)) => {
        const index = saved.findIndex((entry) => entry.id === botId)
        const current = saved[index]
        if (!current || typeof edit !== 'function') {
          throw new Error('bot_not_found')
        }
        const updates = edit(current)
        if (updates === null) {
          return current
        }
        written.push(botId)
        const next = {
          ...current,
          ...updates,
          avatarRevision: (current.avatarRevision ?? 0) + 1
        }
        saved[index] = next
        return next
      }
    }
  }
}

function assistant(id: string, avatar: string | null, extra: Partial<Bot> = {}): Bot {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the picture rule reads only its picture fields.
  return { id, name: 'Willy', avatar, ...extra } as Bot
}

async function given(bot: Bot, store = ForkStore.inMemory()) {
  const host = pictureHost([bot])
  const next = await giveAssistantDefaultPicture(host, store, bot)
  return { next, host, store }
}

describe('the assistant default picture', () => {
  it('gives a fresh assistant the Fuzzy Orca on its own swatch, once', async () => {
    const { next, host, store } = await given(assistant('willy', 'mascot:F14'))
    expect(next.avatar).toBe('mascot:F16')
    expect(next.avatarColor).toBeNull()
    expect(await giveAssistantDefaultPicture(host, store, next)).toBe(next)
    expect(host.written).toEqual(['willy'])
  })

  it('moves the FAS-03 upload an earlier build gave, fresh or over the blue mark', async () => {
    const earlier = [
      { avatarRevision: 1, generatedOverMascot: 'mascot:F06' },
      { avatarRevision: 2 }
    ]
    for (const shape of earlier) {
      const store = ForkStore.inMemory()
      store.write('assistant', 'default-picture', { botId: 'willy', givenAt: 1 })
      const { next } = await given(assistant('willy', 'upload:10ed1efd17bc91c8', shape), store)
      expect(next.avatar).toBe('mascot:F16')
    }
  })

  it('moves the blue mark it gave over a mascot', async () => {
    const { next } = await given(
      assistant('willy', 'upload:acb9f6c7f5a03548', {
        avatarRevision: 1,
        generatedOverMascot: 'mascot:F06'
      })
    )
    expect(next.avatar).toBe('mascot:F16')
  })

  it('keeps a picture the owner chose: an upload, a later FAS-03 choice, a color or a mascot', async () => {
    const chosen = [
      assistant('willy', 'upload:0123456789abcdef', { avatarRevision: 1 }),
      assistant('willy', 'upload:acb9f6c7f5a03548', { avatarRevision: 1 }),
      assistant('willy', 'upload:10ed1efd17bc91c8', { avatarRevision: 1 }),
      assistant('willy', 'upload:10ed1efd17bc91c8', {
        avatarRevision: 2,
        generatedOverMascot: 'mascot:F16'
      }),
      assistant('willy', 'upload:10ed1efd17bc91c8', { avatarRevision: 3 }),
      assistant('willy', 'upload:10ed1efd17bc91c8', { avatarRevision: 2, avatarColor: '#1f2126' }),
      assistant('willy', 'mascot:F06', { avatarRevision: 2 })
    ]
    for (const bot of chosen) {
      const { next, host } = await given(bot)
      expect(next).toEqual(bot)
      expect(host.written).toEqual([])
    }
  })

  it('leaves a picture the owner set while it was deciding', async () => {
    const stale = assistant('willy', 'upload:10ed1efd17bc91c8', { avatarRevision: 2 })
    const host = pictureHost([assistant('willy', 'mascot:F03', { avatarRevision: 3 })])
    const next = await giveAssistantDefaultPicture(host, ForkStore.inMemory(), stale)
    expect(next.avatar).toBe('mascot:F03')
    expect(host.written).toEqual([])
  })

  it('is given again to an assistant made anew', async () => {
    const store = ForkStore.inMemory()
    const host = pictureHost([assistant('willy', null), assistant('willy-2', null)])
    await giveAssistantDefaultPicture(host, store, assistant('willy', null))
    await giveAssistantDefaultPicture(host, store, assistant('willy-2', null))
    expect(host.written).toEqual(['willy', 'willy-2'])
  })
})
