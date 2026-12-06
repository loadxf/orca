import { describe, expect, it, vi } from 'vitest'
import type {
  AgentSessionPromptSuggestion,
  AgentSessionStatusSummary
} from '../../../shared/agent-session/agent-session-wire'
import { hostTestRestingOptionsRecord } from '../agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  createStructuredSuggestedReplies,
  type StructuredSuggestedRepliesDeps
} from './structured-suggested-replies'

const SESSION = 'session-1'
const CONVERSATION = [
  { kind: 'message' as const, role: 'user', text: 'Fix the login bug' },
  { kind: 'message' as const, role: 'assistant', text: 'Fixed. Should I also add a test?' }
]

function summary(
  status: AgentSessionStatusSummary['status'],
  turnOutcome?: AgentSessionStatusSummary['turnOutcome']
): AgentSessionStatusSummary {
  return {
    sessionId: SESSION,
    workspaceId: 'workspace-1',
    agent: 'codex',
    status,
    latestPrompt: '',
    updatedAt: 1,
    ...(turnOutcome ? { turnOutcome } : {})
  }
}

function harness(overrides: Partial<StructuredSuggestedRepliesDeps> = {}) {
  const published: (AgentSessionPromptSuggestion | null)[] = []
  let answer = Promise.withResolvers<string | null>()
  const generate = vi.fn((_record: unknown, _prompt: string, signal: AbortSignal) => {
    signal.addEventListener('abort', () => answer.resolve(null), { once: true })
    return answer.promise
  })
  const observe = createStructuredSuggestedReplies({
    enabled: () => true,
    wanted: () => true,
    hasAgentSuggestion: () => false,
    getRecord: () => hostTestRestingOptionsRecord(SESSION),
    isWorkerChat: () => false,
    isBotBackgroundRun: () => false,
    openedByPerson: async () => true,
    readConversation: async () => CONVERSATION,
    generate,
    publish: (_sessionId, suggestion) => published.push(suggestion),
    logger: { warn: () => {}, error: () => {} },
    newId: () => 'suggestion-1',
    ...overrides
  })
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
  return {
    published,
    generate,
    settle,
    /** A turn the host watched run, then its end. */
    turn: async (outcome: AgentSessionStatusSummary['turnOutcome'], replay = false) => {
      observe(summary('working'), { replay })
      observe(summary('idle', outcome), { replay })
      await settle()
    },
    observe,
    answer: (text: string | null) => {
      answer.resolve(text)
      answer = Promise.withResolvers<string | null>()
    }
  }
}

describe('Suggest next message', () => {
  it('suggests once after a person’s clean turn and withdraws it when the next turn starts', async () => {
    const chat = harness()
    await chat.turn('success')
    expect(chat.generate).toHaveBeenCalledTimes(1)
    chat.answer('"Yes, add a test."')
    await chat.settle()
    expect(chat.published).toEqual([
      { id: 'suggestion-1', text: 'Yes, add a test.', origin: 'orca' }
    ])

    // The person sends (from any device): the turn opens and the suggestion goes.
    chat.observe(summary('working'), { replay: false })
    expect(chat.published.at(-1)).toBeNull()
  })

  it.each([
    ['a failed turn', { outcome: 'failure' as const }],
    ['a stopped turn', { outcome: 'cancellation' as const }],
    ['an interrupted turn', { outcome: 'interruption' as const }],
    ['a replayed status', { outcome: 'success' as const, replay: true }],
    ['the switch off', { outcome: 'success' as const, deps: { enabled: () => false } }],
    ['no reader asking', { outcome: 'success' as const, deps: { wanted: () => false } }],
    ['a worker chat', { outcome: 'success' as const, deps: { isWorkerChat: () => true } }],
    [
      'a bot’s background run',
      { outcome: 'success' as const, deps: { isBotBackgroundRun: () => true } }
    ],
    [
      'an Orca-origin turn',
      { outcome: 'success' as const, deps: { openedByPerson: async () => false } }
    ],
    [
      'the agent’s own guess',
      { outcome: 'success' as const, deps: { hasAgentSuggestion: () => true } }
    ]
  ])(
    'never asks an agent after %s',
    async (
      _case,
      {
        outcome,
        replay,
        deps
      }: {
        outcome: AgentSessionStatusSummary['turnOutcome']
        replay?: boolean
        deps?: Partial<StructuredSuggestedRepliesDeps>
      }
    ) => {
      const chat = harness(deps)
      await chat.turn(outcome, replay)
      expect(chat.generate).not.toHaveBeenCalled()
      expect(chat.published).toEqual([])
    }
  )

  it('drops a suggestion still being written when the person sends first', async () => {
    const chat = harness()
    await chat.turn('success')
    chat.observe(summary('working'), { replay: false })
    expect(chat.generate.mock.calls[0][2].aborted).toBe(true)
    chat.answer('Too late')
    await chat.settle()
    expect(chat.published).toEqual([])
  })
})
