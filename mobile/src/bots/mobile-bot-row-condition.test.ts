import { describe, expect, it } from 'vitest'
import type { RuntimeWorktreeAgentRow } from '../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import { mobileBotRowCondition, unreadAgentThreadCount } from './mobile-bot-row-condition'

const NOW = 1_000_000

function chat(
  paneKey: string,
  activity: RuntimeWorktreeAgentRow['activity'],
  at: number
): RuntimeWorktreeAgentRow {
  return {
    paneKey,
    parentPaneKey: null,
    state: 'done',
    agentType: 'claude',
    prompt: '',
    taskTitle: null,
    displayName: null,
    lastAssistantMessage: null,
    toolName: null,
    toolInput: null,
    interrupted: false,
    stateStartedAt: at,
    updatedAt: at,
    activity
  }
}

const listed = (status: 'done' | 'failed', unread: boolean) =>
  ({ listed: true, status, unread, clearable: true, sortAt: 0, title: '' }) as const

describe('mobileBotRowCondition', () => {
  it('says how the latest chat ended once the bot is quiet, and what it does while it is not', () => {
    const agents = [chat('a', listed('done', false), 10), chat('b', listed('failed', true), 20)]
    const quiet = { dot: 'active', paused: false, needsYou: 0, agents, now: NOW } as const
    expect(mobileBotRowCondition(quiet)).toBe('resolve')
    expect(mobileBotRowCondition({ ...quiet, agents: [agents[0]!] })).toBe('done')
    expect(mobileBotRowCondition({ ...quiet, dot: 'working' })).toBe('working')
    expect(mobileBotRowCondition({ ...quiet, dot: 'working', needsYou: 1 })).toBe('needs-you')
    expect(mobileBotRowCondition({ ...quiet, paused: true })).toBeNull()
    expect(mobileBotRowCondition({ ...quiet, dot: null })).toBeNull()
    expect(mobileBotRowCondition({ ...quiet, agents: [] })).toBe('done')
    expect(unreadAgentThreadCount(agents)).toBe(1)
  })
})
