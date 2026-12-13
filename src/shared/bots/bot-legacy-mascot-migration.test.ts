import { describe, expect, it } from 'vitest'
import { makeTestBot } from '../../main/bots/bot.test-fixture'
import { normalizeBotAvatar, parseBotAvatar } from '../bot-avatar'
import { normalizePersistedBots } from '../bot-types'
import { BotUpdate } from '../rpc-contract/bots-params'
import { parseBotPackage } from './bot-package'

// Fixed forever: a saved bot, share or older client's retired mascot must always load as the same creature.
const LEGACY = {
  A1: 'F14',
  B1: 'F15',
  D1: 'F07',
  E1: 'F05',
  F1: 'F12',
  G1: 'F02',
  H1: 'F06',
  H2: 'F10',
  I1: 'F08',
  J1: 'F04',
  K2: 'F01',
  L2: 'F09',
  M1: 'F11',
  N1: 'F03',
  O1: 'F01',
  P3: 'F05',
  Q1: 'F03',
  R3: 'F06',
  S2: 'F14',
  T1: 'F13'
}

describe('retired mascots', () => {
  it('reads each retired id as its fixed stand-in, and the new ids as themselves', () => {
    for (const [old, id] of Object.entries(LEGACY)) {
      expect(normalizeBotAvatar(`mascot:${old}`)).toBe(`mascot:${id}`)
    }
    // The retired F1 is not the new F01.
    expect(parseBotAvatar('mascot:F01')).toEqual({ kind: 'mascot', id: 'F01' })
    expect(parseBotAvatar('mascot:F1')).toEqual({ kind: 'mascot', id: 'F12' })
    expect(parseBotAvatar('mascot:Z9')).toBeNull()
    expect(normalizeBotAvatar('mascot:Z9')).toBe('mascot:Z9')
  })

  it('loads a saved bot with its stand-in, keeping its color and old outfit, and saves it unchanged after', () => {
    const saved = JSON.parse(
      JSON.stringify([
        makeTestBot({ avatar: 'mascot:H1', avatarColor: '#1f2126', avatarOutfit: 'tie' })
      ])
    )
    const [loaded] = normalizePersistedBots(saved)
    expect(loaded).toMatchObject({
      avatar: 'mascot:F06',
      avatarColor: '#1f2126',
      avatarOutfit: 'tie'
    })
    expect(normalizePersistedBots(JSON.parse(JSON.stringify([loaded])))).toEqual([loaded])
  })

  it("takes an older share's or client's retired mascot as its stand-in", () => {
    const { bot } = parseBotPackage({
      schemaVersion: 1,
      name: 'Release notes',
      avatar: { mascot: 'E1', color: '#f4c4cf' },
      purpose: 'Drafts release notes.',
      agentHint: 'claude',
      skills: [],
      tools: [],
      connectors: [],
      schedules: [],
      eventSuggestions: [],
      memory: []
    })
    expect(bot.avatar).toEqual({ mascot: 'F05', color: '#f4c4cf' })
    const edit = BotUpdate.parse({ botId: 'b1', updates: { avatar: 'mascot:T1' } })
    expect(edit.updates.avatar).toBe('mascot:F13')
  })
})
