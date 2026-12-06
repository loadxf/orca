import { describe, expect, it, vi } from 'vitest'
import type {
  AgentSessionPromptSuggestion,
  AgentSessionStatusSummary
} from '../../../shared/agent-session/agent-session-wire'
import { hostTestRestingOptionsRecord } from '../agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  isToolFreeSuggestionAgent,
  nativeChatSuggestionAgents
} from '../../../shared/native-chat/settings/native-chat-suggested-replies'
import { planCommitMessageGeneration } from '../../../shared/source-control/ai/generation/commit-message-plan'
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
    getRecord: () => hostTestRestingOptionsRecord(SESSION),
    isWorkerChat: () => false,
    isBotBackgroundRun: () => false,
    readEndedTurn: async () => CONVERSATION,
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
      'a turn Orca or an agent opened',
      { outcome: 'success' as const, deps: { readEndedTurn: async () => null } }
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

  it('stops a suggestion still being written on /clear or rewind', async () => {
    const chat = harness()
    await chat.turn('success')
    chat.observe.cancel(SESSION)
    expect(chat.generate.mock.calls[0][2].aborted).toBe(true)
    chat.answer('About the old context')
    await chat.settle()
    expect(chat.published).toEqual([])
  })

  it('always gives the agent the person’s message, however long the reply ran', async () => {
    const replies = Array.from({ length: 30 }, (_, index) => ({
      kind: 'message' as const,
      role: 'assistant',
      text: `Step ${index} `.repeat(200)
    }))
    const chat = harness({ readEndedTurn: async () => [CONVERSATION[0], ...replies] })
    await chat.turn('success')
    const prompt = chat.generate.mock.calls[0][1]
    expect(prompt).toContain('Person: Fix the login bug')
    expect(prompt).toContain('Step 29')
  })

  it('writes suggestions only with agents whose runs reach no tools', () => {
    expect(nativeChatSuggestionAgents().map((agent) => agent.id)).toEqual(
      expect.arrayContaining(['claude', 'pi', 'omp', 'jcode', 'kimi'])
    )
    for (const agent of ['codex', 'copilot', 'opencode', 'opencode2', 'cursor', 'dsh', 'muse']) {
      expect(isToolFreeSuggestionAgent(agent)).toBe(false)
    }
    // Each listed agent's own text run turns its tools off (Kimi's is its agent-file policy).
    for (const agentId of ['claude', 'pi', 'omp', 'jcode'] as const) {
      const planned = planCommitMessageGeneration(
        { agentId, model: agentId === 'claude' ? 'haiku' : 'default', toolFree: true },
        'Hi'
      )
      const args = planned.ok ? planned.plan.args : []
      expect(
        args.includes('--no-tools') ||
          args.includes('--tools=') ||
          (args.includes('--tools') && args[args.indexOf('--tools') + 1] === ''),
        agentId
      ).toBe(true)
    }
  })
})
