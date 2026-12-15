import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  ForkStatusSweepPreviewResult,
  ForkStatusSweepRunResult
} from '../../shared/fork-bots/fork-status-sweep'
import { findCommandSpec, isCommandGroup } from '../arguments/args'
import { formatGroupHelp } from '../discovery/help'
import { COMMAND_SPECS } from '../specs'
import type { HandlerContext } from '../dispatch/dispatch'
import {
  FORK_BOT_STATUS_SWEEP_HANDLERS,
  formatStatusSweepPreview,
  formatStatusSweepRun,
  parseStatusSweepCommonParams,
  parseStatusSweepRunParams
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
  it('registers preview and run specs under the bot status-sweep command group', () => {
    expect(isCommandGroup(COMMAND_SPECS, ['bot', 'status-sweep'])).toBe(true)
    expect(findCommandSpec(COMMAND_SPECS, ['bot', 'status-sweep', 'preview'])).toBeDefined()
    expect(findCommandSpec(COMMAND_SPECS, ['bot', 'status-sweep', 'run'])).toBeDefined()
    const help = formatGroupHelp(COMMAND_SPECS, ['bot', 'status-sweep'])
    expect(help).toContain('preview')
    expect(help).toContain('run')
  })

  it('validates --kind, --session, --dormant-hours, and --timeout-seconds flags strictly', () => {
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

  it('dispatches preview and run RPC calls and prints machine-readable JSON and human summaries', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const call = vi.fn(async (method: string) => ({
      ok: true as const,
      result: method === 'bots.fork.previewStatusSweep' ? PREVIEW_RESULT : RUN_RESULT
    }))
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
      'bots.fork.runStatusSweep',
      { sessionIds: ['aaaaaaa1-1111-4111-8111-111111111111'], timeoutMs: 90_000 },
      expect.objectContaining({ timeoutMs: expect.any(Number) })
    )
    const runJson = JSON.parse(String(logSpy.mock.calls[0]?.[0]))
    expect(runJson.result.counts.confirmed_autoarchived).toBe(1)
    expect(runJson.result.chats[0].archiveConfirmation.confirmed).toBe(true)

    expect(formatStatusSweepPreview(PREVIEW_RESULT)).toContain('1 eligible (1 bot, 0 agent)')
    expect(formatStatusSweepRun(RUN_RESULT)).toContain('1 confirmed_autoarchived')
  })
})
