import { describe, expect, it } from 'vitest'
import {
  matchHandoffBotTarget,
  matchSwitchModelTarget,
  parseChatNlCommand,
  type SwitchModelCandidate
} from './chat-nl-commands'

const CANDIDATES: SwitchModelCandidate[] = [
  {
    agent: 'antigravity',
    agentLabel: 'Antigravity',
    models: [
      { value: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' },
      { value: 'gemini-3-flash', label: 'Gemini 3 Flash' }
    ]
  },
  {
    agent: 'claude',
    agentLabel: 'Claude Code',
    models: [
      { value: 'opus', label: 'Opus 5.5' },
      { value: 'sonnet', label: 'Sonnet 5.5' }
    ]
  },
  {
    agent: 'codex',
    agentLabel: 'Codex',
    models: [{ value: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' }]
  }
]

describe('chat-nl-commands', () => {
  it('parses switch-model and handoff commands cleanly', () => {
    expect(parseChatNlCommand('switch to neon')).toEqual({ kind: 'switch', target: 'neon' })
    expect(parseChatNlCommand('Please switch model to Claude Opus.')).toEqual({
      kind: 'switch',
      target: 'Claude Opus'
    })
    expect(parseChatNlCommand('handoff to Tom')).toEqual({ kind: 'handoff', targetBot: 'Tom' })
    expect(parseChatNlCommand('hand off this chat to @Willy: check calendar')).toEqual({
      kind: 'handoff',
      targetBot: 'Willy',
      note: 'check calendar'
    })
  })

  it('ignores multi-line or unrelated messages and returns null for non-matching targets', () => {
    expect(parseChatNlCommand('switch to neon\nand do a refactor')).toBeNull()
    expect(matchSwitchModelTarget('dark mode', CANDIDATES)).toBeNull()
    expect(matchSwitchModelTarget('branch main', CANDIDATES)).toBeNull()
  })

  it('matches models and bots across providers and aliases', () => {
    expect(matchSwitchModelTarget('neon', CANDIDATES)).toEqual({
      agent: 'antigravity',
      model: 'gemini-4-neon-high',
      label: 'Gemini 4 Neon (High)'
    })
    expect(matchSwitchModelTarget('sonnet', CANDIDATES)).toEqual({
      agent: 'claude',
      model: 'sonnet',
      label: 'Sonnet 5.5'
    })
    expect(matchSwitchModelTarget('codex', CANDIDATES)).toEqual({
      agent: 'codex',
      label: 'Codex'
    })

    const bots = [
      { id: '1', name: 'Willy' },
      { id: '2', name: 'Tom' }
    ]
    expect(matchHandoffBotTarget('tom', bots)).toEqual({ id: '2', name: 'Tom' })
    expect(matchHandoffBotTarget('unknown', bots)).toBeNull()
  })
})
