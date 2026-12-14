import { describe, expect, it } from 'vitest'
import { BotFailureError } from '../../../src/shared/bots/bot-failure-copy'
import { botGroupRefusalText } from './bot-group-refusal'

const t = ((_key: string, fallback: string) => fallback) as Parameters<
  typeof botGroupRefusalText
>[1]

describe('botGroupRefusalText', () => {
  it('drops the code from a host refusal', () => {
    expect(
      botGroupRefusalText(new Error('project_bots_full: a project holds at most 32 bots.'), t)
    ).toBe('A project holds at most 32 bots.')
  })

  it('keeps a bot failure as it reads', () => {
    const text = botGroupRefusalText(new BotFailureError('groupChanged'), t)
    expect(text).not.toMatch(/groupChanged|Error:/)
    expect(text.length).toBeGreaterThan(0)
  })

  it('says what a project room refuses without the word Error', () => {
    const text = botGroupRefusalText(
      new Error(
        "This is a project's room: its bots and who answers follow the project's settings (Project Settings, Bots)."
      ),
      t
    )
    expect(text.startsWith('This is a project')).toBe(true)
  })
})
