import { describe, expect, it } from 'vitest'
import {
  classifyActiveChatCondition,
  classifyAgentDotCondition,
  classifyBotChatCondition,
  classifyWorkerCondition
} from './chat-condition-status'

const BASE_CHAT = {
  live: 'idle' as const,
  running: [],
  runningTotal: 0,
  finished: [],
  failedTotal: 0,
  closed: false,
  lastActiveAt: 1_700_000_000_000
}

describe('chat-condition-status', () => {
  it('prioritizes Needs You > Resolve > Working > Done for bot chats', () => {
    expect(
      classifyBotChatCondition({
        ...BASE_CHAT,
        live: 'needs-you',
        runningTotal: 1,
        failedTotal: 1
      })
    ).toBe('needs-you')

    expect(classifyBotChatCondition({ ...BASE_CHAT }, { hasIssue: true })).toBe('resolve')
    expect(classifyBotChatCondition({ ...BASE_CHAT, failedTotal: 1 })).toBe('resolve')
    expect(classifyBotChatCondition({ ...BASE_CHAT, live: 'replying' })).toBe('working')
    expect(classifyBotChatCondition({ ...BASE_CHAT, runningTotal: 2 })).toBe('working')
    expect(classifyBotChatCondition(BASE_CHAT)).toBe('done')
    expect(classifyBotChatCondition({ ...BASE_CHAT, closed: true })).toBeNull()
  })

  it('maps worker and agent dot states into the four conditions', () => {
    expect(classifyWorkerCondition('needs-you')).toBe('needs-you')
    expect(classifyWorkerCondition('failed')).toBe('resolve')
    expect(classifyWorkerCondition('unreachable')).toBe('resolve')
    expect(classifyWorkerCondition('running')).toBe('working')
    expect(classifyWorkerCondition('done')).toBe('done')

    expect(classifyAgentDotCondition('permission')).toBe('needs-you')
    expect(classifyAgentDotCondition('waiting')).toBe('needs-you')
    expect(classifyAgentDotCondition('failed')).toBe('resolve')
    expect(classifyAgentDotCondition('interrupted')).toBe('resolve')
    expect(classifyAgentDotCondition('working')).toBe('working')
    expect(classifyAgentDotCondition('monitoring')).toBe('working')
    expect(classifyAgentDotCondition('done')).toBe('done')
    expect(classifyAgentDotCondition('inactive')).toBeNull()
  })

  it('classifies active chat composer state deterministically', () => {
    expect(
      classifyActiveChatCondition({
        isWorking: true,
        hasPendingPrompt: true,
        hasIssue: true,
        hasActivity: true
      })
    ).toBe('needs-you')
    expect(
      classifyActiveChatCondition({
        isWorking: false,
        hasPendingPrompt: false,
        hasIssue: true,
        hasActivity: true
      })
    ).toBe('resolve')
    expect(
      classifyActiveChatCondition({
        isWorking: true,
        hasPendingPrompt: false,
        hasIssue: false,
        hasActivity: true
      })
    ).toBe('working')
    expect(
      classifyActiveChatCondition({
        isWorking: false,
        hasPendingPrompt: false,
        hasIssue: false,
        hasActivity: true
      })
    ).toBe('done')
  })
})
