import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  ForkStatusSweepPreviewResult,
  ForkStatusSweepRunResult,
  ForkStatusSweepRunState
} from '../../shared/fork-bots/fork-status-sweep'
import { findCommandSpec, isCommandGroup } from '../arguments/args'
import { formatGroupHelp } from '../discovery/help'
import { COMMAND_SPECS } from '../specs'
import type { HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError, RuntimeRpcFailureError } from '../runtime/connection/types'
import {
  FORK_BOT_STATUS_SWEEP_HANDLERS,
  formatStatusSweepPreview,
  formatStatusSweepRun,
  formatStatusSweepRunState,
  parseStatusSweepCommonParams,
  parseStatusSweepRunParams,
  parseStatusSweepStatusParams,
  pollStatusSweepToTerminal,
  statusSweepRecoveryCommand
} from './bot-status-sweep'

const PREVIEW_RESULT: ForkStatusSweepPreviewResult = {
  mode: 'preview',
  evaluatedAt: 1_700_000_000_000,
  cutoffMs: 12 * 60 * 60 * 1000,
  cutoffRule: 'strictly_greater_than',
  caller: {
    kind: 'assistant_owner_chat',
    botId: 'bot-willy',
    sessionId: '22222222-2222-4222-8222-222222222222',
    chatId: '22222222-2222-4222-8222-222222222222'
  },
  inventory: {
    totalSeen: 2,
    botChatsSeen: 1,
    agentChatsSeen: 1,
    eligible: 1,
    eligibleBotChats: 1,
    eligibleAgentChats: 0,
    skipped: 1,
    duplicatesCollapsed: 0
  },
  chats: [
    {
      chatId: 'aaaaaaa1-1111-4111-8111-111111111111',
      sessionId: 'aaaaaaa1-1111-4111-8111-111111111111',
      chatKind: 'bot',
      title: 'Dormant bot chat',
      botId: 'bot-builder',
      botName: 'Builder',
      isHomeChat: false,
      workspaceId: 'folder:builder-home',
      worktreeId: null,
      provider: 'codex',
      lastActiveAt: 1_699_940_000_000,
      dormantMs: 60_000_000,
      eligible: true,
      disposition: 'eligible',
      reason: 'Eligible bot chat dormant 60000000ms (> 43200000ms).'
    },
    {
      chatId: 'aaaaaaa2-2222-4222-8222-222222222222',
      sessionId: 'aaaaaaa2-2222-4222-8222-222222222222',
      chatKind: 'agent',
      title: 'Recent agent chat',
      botId: null,
      botName: null,
      isHomeChat: false,
      workspaceId: 'wt-1',
      worktreeId: 'wt-1',
      provider: 'claude',
      lastActiveAt: 1_699_990_000_000,
      dormantMs: 10_000_000,
      eligible: false,
      disposition: 'skipped',
      skipReason: 'within_dormancy_cutoff',
      reason: 'Dormant 10000000ms; requires strictly more than 43200000ms.'
    }
  ],
  unavailableScopes: []
}

const RUN_RESULT: ForkStatusSweepRunResult = {
  mode: 'run',
  startedAt: 1_700_000_000_000,
  finishedAt: 1_700_000_010_000,
  cutoffMs: 12 * 60 * 60 * 1000,
  cutoffRule: 'strictly_greater_than',
  caller: PREVIEW_RESULT.caller,
  inventory: {
    totalSeen: 1,
    botChatsSeen: 1,
    agentChatsSeen: 0,
    eligibleAtListing: 1,
    eligibleBotChatsAtListing: 1,
    eligibleAgentChatsAtListing: 0,
    skippedAtListing: 0,
    duplicatesCollapsed: 0
  },
  counts: {
    totalAccounted: 1,
    dispatched: 1,
    confirmed_autoarchived: 1,
    reported_open_work: 0,
    skipped: 0,
    skippedAtListing: 0,
    skippedAtRecheck: 0,
    skippedBeforeArchive: 0,
    pending: 0,
    failed: 0
  },
  chats: [
    {
      ...PREVIEW_RESULT.chats[0]!,
      outcome: 'confirmed_autoarchived',
      reason:
        'Native Get Status confirmed no open work and post-action readback confirmed archive.',
      reviewEvidence: {
        promptKind: 'native_finish_review',
        verdict: 'complete',
        confirmedNoOpenWork: true,
        reply: 'ALL_COMPLETE'
      },
      archiveConfirmation: {
        attempted: true,
        confirmed: true,
        archivedAfterReadback: true,
        chatId: PREVIEW_RESULT.chats[0]!.chatId,
        sessionId: PREVIEW_RESULT.chats[0]!.sessionId,
        archivedAt: 1_700_000_009_000,
        verifiedAt: 1_700_000_009_500
      }
    }
  ],
  unavailableScopes: []
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('orca bot status-sweep CLI spec, flags, and handlers', () => {
  it('registers preview, run, and status specs under the bot status-sweep command group', () => {
    expect(isCommandGroup(COMMAND_SPECS, ['bot', 'status-sweep'])).toBe(true)
    expect(findCommandSpec(COMMAND_SPECS, ['bot', 'status-sweep', 'preview'])).toMatchObject({
      path: ['bot', 'status-sweep', 'preview'],
      allowedFlags: expect.arrayContaining(['kind', 'session', 'dormant-hours'])
    })
    expect(findCommandSpec(COMMAND_SPECS, ['bot', 'status-sweep', 'run'])).toMatchObject({
      path: ['bot', 'status-sweep', 'run'],
      allowedFlags: expect.arrayContaining(['timeout-seconds'])
    })
    expect(findCommandSpec(COMMAND_SPECS, ['bot', 'status-sweep', 'status'])).toMatchObject({
      path: ['bot', 'status-sweep', 'status'],
      allowedFlags: expect.arrayContaining(['run-id', 'wait'])
    })
    const help = formatGroupHelp(COMMAND_SPECS, ['bot', 'status-sweep'])
    expect(help).toContain('preview')
    expect(help).toContain('run')
    expect(help).toContain('status')
  })

  it('validates --kind, --session, --dormant-hours, --timeout-seconds, --run-id, and --wait flags strictly', () => {
    expect(
      parseStatusSweepCommonParams(
        new Map<string, string | boolean>([
          ['kind', 'bot\0agent\0bot'],
          ['session', 'sess-1\0sess-2'],
          ['dormant-hours', '12.5']
        ])
      )
    ).toEqual({
      kinds: ['bot', 'agent'],
      sessionIds: ['sess-1', 'sess-2'],
      dormantMs: 12.5 * 60 * 60 * 1000
    })

    expect(
      parseStatusSweepRunParams(new Map<string, string | boolean>([['timeout-seconds', '120']]))
    ).toEqual({ timeoutMs: 120_000 })

    expect(
      parseStatusSweepStatusParams(
        new Map<string, string | boolean>([
          ['run-id', 'run-abc'],
          ['wait', true]
        ])
      )
    ).toEqual({ runId: 'run-abc', wait: true })

    expect(() =>
      parseStatusSweepCommonParams(new Map<string, string | boolean>([['kind', 'invalid']]))
    ).toThrow('--kind must be bot or agent')

    expect(() =>
      parseStatusSweepCommonParams(new Map<string, string | boolean>([['dormant-hours', '0']]))
    ).toThrow('--dormant-hours must be a positive number')

    expect(() =>
      parseStatusSweepRunParams(new Map<string, string | boolean>([['timeout-seconds', '9999']]))
    ).toThrow('--timeout-seconds must be at most')
  })

  it('dispatches preview and bounded-poll tracked run/status RPC calls without single-RPC timeout loss', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const runId = 'run-sweep-123'
    const runResultWithId: ForkStatusSweepRunResult = { ...RUN_RESULT, runId }
    const runningState1: ForkStatusSweepRunState = {
      runId,
      status: 'running',
      revision: 1,
      startedAt: RUN_RESULT.startedAt,
      finishedAt: null,
      caller: PREVIEW_RESULT.caller,
      progress: { completed: 0, total: 5, dispatched: 0 }
    }
    const runningState2: ForkStatusSweepRunState = {
      ...runningState1,
      revision: 2,
      progress: { completed: 3, total: 5, dispatched: 3 }
    }
    const completedState: ForkStatusSweepRunState = {
      runId,
      status: 'completed',
      revision: 3,
      startedAt: RUN_RESULT.startedAt,
      finishedAt: RUN_RESULT.finishedAt,
      caller: PREVIEW_RESULT.caller,
      progress: { completed: 1, total: 1, dispatched: 1 },
      result: runResultWithId
    }

    let statusPollCount = 0
    const call = vi.fn(async (method: string) => {
      if (method === 'bots.fork.previewStatusSweep') {
        return { ok: true as const, result: PREVIEW_RESULT }
      }
      if (method === 'bots.fork.startStatusSweep') {
        return { ok: true as const, result: runningState1 }
      }
      if (method === 'bots.fork.statusSweepStatus') {
        statusPollCount += 1
        if (statusPollCount === 1) {
          return { ok: true as const, result: runningState2 }
        }
        return { ok: true as const, result: completedState }
      }
      throw new Error(`Unexpected method ${method}`)
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: status-sweep CLI handlers only invoke client.call.
    const client = { call } as unknown as HandlerContext['client']

    await FORK_BOT_STATUS_SWEEP_HANDLERS['bot status-sweep preview']!({
      flags: new Map<string, string | boolean>([['kind', 'bot']]),
      client,
      cwd: '.',
      json: true
    })

    expect(call).toHaveBeenCalledWith(
      'bots.fork.previewStatusSweep',
      { kinds: ['bot'] },
      expect.objectContaining({ timeoutMs: 60_000 })
    )
    const previewJson = JSON.parse(String(logSpy.mock.calls[0]?.[0]))
    expect(previewJson.result.mode).toBe('preview')
    expect(previewJson.result.inventory.eligible).toBe(1)

    logSpy.mockClear()
    await FORK_BOT_STATUS_SWEEP_HANDLERS['bot status-sweep run']!({
      flags: new Map<string, string | boolean>([
        ['session', 'aaaaaaa1-1111-4111-8111-111111111111'],
        ['timeout-seconds', '90']
      ]),
      client,
      cwd: '.',
      json: true
    })

    expect(call).toHaveBeenCalledWith(
      'bots.fork.startStatusSweep',
      { sessionIds: ['aaaaaaa1-1111-4111-8111-111111111111'], timeoutMs: 90_000 },
      expect.objectContaining({ timeoutMs: 60_000 })
    )
    expect(call).toHaveBeenCalledWith(
      'bots.fork.statusSweepStatus',
      { runId, afterRevision: 1, waitMs: 25_000 },
      expect.objectContaining({ timeoutMs: 45_000 })
    )
    expect(call).toHaveBeenCalledWith(
      'bots.fork.statusSweepStatus',
      { runId, afterRevision: 2, waitMs: 25_000 },
      expect.objectContaining({ timeoutMs: 45_000 })
    )
    const runJson = JSON.parse(String(logSpy.mock.calls[0]?.[0]))
    expect(runJson.result.runId).toBe(runId)
    expect(runJson.result.counts.confirmed_autoarchived).toBe(1)
    expect(runJson.result.chats[0].archiveConfirmation.confirmed).toBe(true)

    logSpy.mockClear()
    statusPollCount = 0
    await FORK_BOT_STATUS_SWEEP_HANDLERS['bot status-sweep status']!({
      flags: new Map<string, string | boolean>([['run-id', runId]]),
      client,
      cwd: '.',
      json: false
    })
    expect(logSpy.mock.calls[0]?.[0]).toContain('3/5 chats accounted')

    logSpy.mockClear()
    await FORK_BOT_STATUS_SWEEP_HANDLERS['bot status-sweep status']!({
      flags: new Map<string, string | boolean>([
        ['run-id', runId],
        ['wait', true]
      ]),
      client,
      cwd: '.',
      json: true
    })
    const statusWaitJson = JSON.parse(String(logSpy.mock.calls[0]?.[0]))
    expect(statusWaitJson.result.runId).toBe(runId)
    expect(statusWaitJson.result.counts.confirmed_autoarchived).toBe(1)

    expect(formatStatusSweepPreview(PREVIEW_RESULT)).toContain('1 eligible (1 bot, 0 agent)')
    expect(formatStatusSweepRun(RUN_RESULT)).toContain('1 confirmed_autoarchived')
    expect(formatStatusSweepRunState(runningState2)).toContain('3/5 chats accounted')
    expect(formatStatusSweepRunState(completedState)).toContain('1 confirmed_autoarchived')
  })

  it('recovers from transient poll errors with bounded retry and preserves the final report', async () => {
    const runId = 'run-transient-retry'
    const runResultWithId: ForkStatusSweepRunResult = { ...RUN_RESULT, runId }
    const runningState: ForkStatusSweepRunState = {
      runId,
      status: 'running',
      revision: 1,
      startedAt: RUN_RESULT.startedAt,
      finishedAt: null,
      caller: PREVIEW_RESULT.caller,
      progress: { completed: 0, total: 1, dispatched: 0 }
    }
    const completedState: ForkStatusSweepRunState = {
      ...runningState,
      status: 'completed',
      revision: 2,
      finishedAt: RUN_RESULT.finishedAt,
      progress: { completed: 1, total: 1, dispatched: 1 },
      result: runResultWithId
    }

    let pollAttempts = 0
    const sleeps: number[] = []
    const call = vi.fn(async (method: string) => {
      expect(method).toBe('bots.fork.statusSweepStatus')
      pollAttempts += 1
      if (pollAttempts === 1) {
        throw new RuntimeClientError('runtime_timeout', 'Timed out waiting for status poll.')
      }
      if (pollAttempts === 2) {
        throw new RuntimeClientError('runtime_unavailable', 'Transient IPC blip.')
      }
      return {
        id: 'poll-ok',
        ok: true as const,
        result: completedState,
        _meta: { runtimeId: 'rt-1' }
      }
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: pollStatusSweepToTerminal only invokes client.call.
    const client = { call } as unknown as HandlerContext['client']

    const settled = await pollStatusSweepToTerminal(
      client,
      {
        kind: 'started',
        response: { id: 'start-1', ok: true, result: runningState, _meta: { runtimeId: 'rt-1' } }
      },
      {
        maxConsecutiveRetries: 3,
        retryBaseMs: 100,
        sleep: async (ms) => {
          sleeps.push(ms)
        }
      }
    )

    expect(pollAttempts).toBe(3)
    expect(sleeps).toEqual([100, 200])
    expect(settled.state.status).toBe('completed')
    expect(settled.state.result?.runId).toBe(runId)
    expect(settled.state.result?.counts.confirmed_autoarchived).toBe(1)
  })

  it('surfaces runId and exact recovery command when transient poll retries exhaust or a non-retryable poll error occurs', async () => {
    const runId = 'run-exhausted-42'
    const recoveryCommand = statusSweepRecoveryCommand(runId)
    expect(recoveryCommand).toBe(
      'orca bot status-sweep status --run-id run-exhausted-42 --wait --json'
    )

    const runningState: ForkStatusSweepRunState = {
      runId,
      status: 'running',
      revision: 1,
      startedAt: RUN_RESULT.startedAt,
      finishedAt: null,
      caller: PREVIEW_RESULT.caller,
      progress: { completed: 0, total: 2, dispatched: 0 }
    }

    let transientCalls = 0
    const transientClientStub = {
      call: async () => {
        transientCalls += 1
        throw new Error('runtime_timeout: poll timed out')
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: pollStatusSweepToTerminal only invokes client.call.
    const transientClient = transientClientStub as unknown as HandlerContext['client']

    let caughtTransient: unknown
    try {
      await pollStatusSweepToTerminal(
        transientClient,
        {
          kind: 'started',
          response: { id: 'start-1', ok: true, result: runningState, _meta: { runtimeId: 'rt-1' } }
        },
        { maxConsecutiveRetries: 2, retryBaseMs: 10, sleep: async () => undefined }
      )
    } catch (error) {
      caughtTransient = error
    }

    expect(transientCalls).toBe(3)
    expect(caughtTransient).toBeInstanceOf(RuntimeClientError)
    if (!(caughtTransient instanceof RuntimeClientError)) {
      throw new Error('Expected RuntimeClientError for exhausted transient poll retries')
    }
    expect(caughtTransient.code).toBe('runtime_timeout')
    expect(caughtTransient.message).toContain(runId)
    expect(caughtTransient.message).toContain(recoveryCommand)
    expect(caughtTransient.data).toMatchObject({
      runId,
      recoveryCommand,
      nextSteps: [recoveryCommand]
    })

    let nonRetryableCalls = 0
    const nonRetryableClientStub = {
      call: async () => {
        nonRetryableCalls += 1
        throw new RuntimeRpcFailureError({
          id: 'poll-err',
          ok: false,
          error: { code: 'status_sweep_run_not_found', message: 'Run missing after restart' }
        })
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: pollStatusSweepToTerminal only invokes client.call.
    const nonRetryableClient = nonRetryableClientStub as unknown as HandlerContext['client']

    let caughtNonRetryable: unknown
    try {
      await pollStatusSweepToTerminal(
        nonRetryableClient,
        {
          kind: 'started',
          response: { id: 'start-2', ok: true, result: runningState, _meta: { runtimeId: 'rt-1' } }
        },
        { maxConsecutiveRetries: 3, retryBaseMs: 10, sleep: async () => undefined }
      )
    } catch (error) {
      caughtNonRetryable = error
    }

    expect(nonRetryableCalls).toBe(1)
    expect(caughtNonRetryable).toBeInstanceOf(RuntimeClientError)
    if (!(caughtNonRetryable instanceof RuntimeClientError)) {
      throw new Error('Expected RuntimeClientError for non-retryable poll failure')
    }
    expect(caughtNonRetryable.code).toBe('status_sweep_run_not_found')
    expect(caughtNonRetryable.message).toContain(runId)
    expect(caughtNonRetryable.message).toContain(recoveryCommand)
    expect(caughtNonRetryable.data).toMatchObject({ runId, recoveryCommand })
  })
})
