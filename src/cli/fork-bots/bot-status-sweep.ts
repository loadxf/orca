// `orca bot status-sweep preview|run|status`: preview, run, or retrieve native Get Status sweeps
// across dormant nonarchived bot and agent chats (verified owner chat or direct owner only).
import {
  STATUS_SWEEP_MAX_DORMANT_MS,
  STATUS_SWEEP_MAX_TIMEOUT_MS,
  type ForkStatusSweepChatKind,
  type ForkStatusSweepPreviewInput,
  type ForkStatusSweepPreviewResult,
  type ForkStatusSweepRunInput,
  type ForkStatusSweepRunResult,
  type ForkStatusSweepRunState,
  type ForkStatusSweepStatusInput
} from '../../shared/fork-bots/fork-status-sweep'
import {
  getOptionalNumberFlag,
  getOptionalPositiveIntegerFlag,
  getOptionalStringFlag,
  getRepeatedStringFlag
} from '../arguments/flags'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'

const PREVIEW_RPC_TIMEOUT_MS = 60_000
const START_RPC_TIMEOUT_MS = 60_000
const STATUS_POLL_WAIT_MS = 25_000
const STATUS_POLL_RPC_TIMEOUT_MS = 45_000
const HOUR_MS = 60 * 60 * 1000

function isSweepChatKind(value: string): value is ForkStatusSweepChatKind {
  return value === 'bot' || value === 'agent'
}

export function parseStatusSweepCommonParams(
  flags: Map<string, string | boolean>
): ForkStatusSweepPreviewInput {
  const rawKinds = getRepeatedStringFlag(flags, 'kind')
  const kinds: ForkStatusSweepChatKind[] = []
  for (const raw of rawKinds) {
    const normalized = raw.trim().toLowerCase()
    if (!isSweepChatKind(normalized)) {
      throw new RuntimeClientError('invalid_argument', '--kind must be bot or agent')
    }
    if (!kinds.includes(normalized)) {
      kinds.push(normalized)
    }
  }

  const sessionIds = getRepeatedStringFlag(flags, 'session')
  const dormantHours = getOptionalNumberFlag(flags, 'dormant-hours')
  let dormantMs: number | undefined
  if (dormantHours !== undefined) {
    if (dormantHours <= 0) {
      throw new RuntimeClientError('invalid_argument', '--dormant-hours must be a positive number')
    }
    dormantMs = Math.round(dormantHours * HOUR_MS)
    if (
      !Number.isSafeInteger(dormantMs) ||
      dormantMs <= 0 ||
      dormantMs > STATUS_SWEEP_MAX_DORMANT_MS
    ) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--dormant-hours exceeds supported maximum (${STATUS_SWEEP_MAX_DORMANT_MS / HOUR_MS} hours)`
      )
    }
  }

  return {
    ...(kinds.length > 0 ? { kinds } : {}),
    ...(sessionIds.length > 0 ? { sessionIds } : {}),
    ...(dormantMs !== undefined ? { dormantMs } : {})
  }
}

export function parseStatusSweepRunParams(
  flags: Map<string, string | boolean>
): ForkStatusSweepRunInput {
  const common = parseStatusSweepCommonParams(flags)
  const timeoutSeconds = getOptionalPositiveIntegerFlag(flags, 'timeout-seconds')
  let timeoutMs: number | undefined
  if (timeoutSeconds !== undefined) {
    timeoutMs = timeoutSeconds * 1000
    if (timeoutMs > STATUS_SWEEP_MAX_TIMEOUT_MS) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--timeout-seconds must be at most ${STATUS_SWEEP_MAX_TIMEOUT_MS / 1000}`
      )
    }
  }
  return {
    ...common,
    ...(timeoutMs !== undefined ? { timeoutMs } : {})
  }
}

function formatDurationHours(ms: number | null): string {
  if (ms === null) {
    return 'unknown'
  }
  return `${(ms / HOUR_MS).toFixed(2)}h`
}

function formatOwnerLabel(chat: {
  chatKind: ForkStatusSweepChatKind
  botName: string | null
  workspaceId: string | null
}): string {
  if (chat.chatKind === 'bot') {
    return `bot:${chat.botName ?? 'unknown'}`
  }
  return `agent:${chat.workspaceId ?? 'unknown'}`
}

export function formatStatusSweepPreview(result: ForkStatusSweepPreviewResult): string {
  const lines = [
    `Status sweep preview (cutoff > ${formatDurationHours(result.cutoffMs)}): ${result.inventory.eligible} eligible (${result.inventory.eligibleBotChats} bot, ${result.inventory.eligibleAgentChats} agent), ${result.inventory.skipped} skipped, ${result.inventory.totalSeen} total seen.`
  ]
  for (const chat of result.chats) {
    const tag = chat.eligible ? 'ELIGIBLE' : `SKIPPED(${chat.skipReason ?? 'skipped'})`
    lines.push(
      `  [${tag}] ${chat.chatId}  ${formatOwnerLabel(chat)}  "${chat.title}"  dormant=${formatDurationHours(chat.dormantMs)}  ${chat.reason}`
    )
  }
  for (const scope of result.unavailableScopes) {
    lines.push(`  [SCOPE:${scope.scope}] (${scope.code}) ${scope.reason}`)
  }
  return lines.join('\n')
}

export function formatStatusSweepRun(result: ForkStatusSweepRunResult): string {
  const { counts, inventory } = result
  const lines = [
    `Status sweep run (cutoff > ${formatDurationHours(result.cutoffMs)}): ${counts.confirmed_autoarchived} confirmed_autoarchived, ${counts.reported_open_work} reported_open_work, ${counts.skipped} skipped, ${counts.pending} pending, ${counts.failed} failed (${counts.totalAccounted}/${inventory.totalSeen} accounted, ${counts.dispatched} dispatched).`
  ]
  for (const chat of result.chats) {
    const detail =
      chat.outcome === 'skipped'
        ? `${chat.skipReason ?? 'skipped'}: ${chat.reason}`
        : chat.outcome === 'reported_open_work'
          ? `open(${chat.openItems?.length ?? 0}): ${(chat.openItems ?? []).join('; ')}`
          : chat.outcome === 'failed'
            ? `${chat.error?.code ?? 'failed'}: ${chat.error?.message ?? chat.reason}`
            : chat.outcome === 'pending'
              ? (chat.pendingReason ?? chat.reason)
              : `archivedAt=${chat.archiveConfirmation?.archivedAt ?? 'unknown'}`
    lines.push(
      `  [${chat.outcome}] ${chat.chatId}  ${formatOwnerLabel(chat)}  "${chat.title}"  dormant=${formatDurationHours(chat.dormantMs)}  ${detail}`
    )
  }
  for (const scope of result.unavailableScopes) {
    lines.push(`  [SCOPE:${scope.scope}] (${scope.code}) ${scope.reason}`)
  }
  return lines.join('\n')
}

export function parseStatusSweepStatusParams(flags: Map<string, string | boolean>): {
  runId?: string
  wait: boolean
} {
  const runId = getOptionalStringFlag(flags, 'run-id')
  const wait = flags.get('wait') === true
  return {
    ...(runId ? { runId } : {}),
    wait
  }
}

export function formatStatusSweepRunState(state: ForkStatusSweepRunState): string {
  if (state.status === 'completed' && state.result) {
    return formatStatusSweepRun(state.result)
  }
  if (state.status === 'failed') {
    const code = state.error?.code ?? 'status_sweep_failed'
    const message = state.error?.message ?? 'Status sweep failed.'
    return `Status sweep run ${state.runId} failed (${code}): ${message}`
  }
  const total = state.progress.total === null ? 'listing' : String(state.progress.total)
  return `Status sweep run ${state.runId} running: ${state.progress.completed}/${total} chats accounted (${state.progress.dispatched} dispatched).`
}

async function pollStatusSweepToTerminal(
  client: HandlerContext['client'],
  initial:
    | {
        kind: 'started'
        response: Awaited<ReturnType<HandlerContext['client']['call']>> & {
          result: ForkStatusSweepRunState
        }
      }
    | { kind: 'lookup'; runId?: string }
): Promise<{
  response: Awaited<ReturnType<HandlerContext['client']['call']>>
  state: ForkStatusSweepRunState
}> {
  let lastResponse: Awaited<ReturnType<HandlerContext['client']['call']>>
  let state: ForkStatusSweepRunState
  if (initial.kind === 'started') {
    lastResponse = initial.response
    state = initial.response.result
  } else {
    const params: ForkStatusSweepStatusInput = {
      ...(initial.runId ? { runId: initial.runId } : {}),
      waitMs: STATUS_POLL_WAIT_MS
    }
    const fetched = await client.call<ForkStatusSweepRunState>(
      'bots.fork.statusSweepStatus',
      params,
      { timeoutMs: STATUS_POLL_RPC_TIMEOUT_MS }
    )
    lastResponse = fetched
    state = fetched.result
  }
  while (state.status === 'running') {
    const polled = await client.call<ForkStatusSweepRunState>(
      'bots.fork.statusSweepStatus',
      {
        runId: state.runId,
        afterRevision: state.revision,
        waitMs: STATUS_POLL_WAIT_MS
      },
      { timeoutMs: STATUS_POLL_RPC_TIMEOUT_MS }
    )
    lastResponse = polled
    state = polled.result
  }
  if (state.status === 'failed') {
    throw new RuntimeClientError(
      state.error?.code ?? 'status_sweep_failed',
      state.error?.message ?? `Status sweep run ${state.runId} failed.`
    )
  }
  if (state.status !== 'completed' || !state.result) {
    throw new RuntimeClientError(
      'status_sweep_incomplete',
      `Status sweep run ${state.runId} ended in unexpected state (${state.status}) without a report.`
    )
  }
  return {
    response: lastResponse,
    state
  }
}

export const FORK_BOT_STATUS_SWEEP_HANDLERS: Record<string, CommandHandler> = {
  'bot status-sweep preview': async ({ flags, client, json }) => {
    const params = parseStatusSweepCommonParams(flags)
    const response = await client.call<ForkStatusSweepPreviewResult>(
      'bots.fork.previewStatusSweep',
      params,
      { timeoutMs: PREVIEW_RPC_TIMEOUT_MS }
    )
    printResult(response, json, formatStatusSweepPreview)
  },
  'bot status-sweep run': async ({ flags, client, json }) => {
    const params = parseStatusSweepRunParams(flags)
    const started = await client.call<ForkStatusSweepRunState>(
      'bots.fork.startStatusSweep',
      params,
      { timeoutMs: START_RPC_TIMEOUT_MS }
    )
    const { response, state } = await pollStatusSweepToTerminal(client, {
      kind: 'started',
      response: started
    })
    printResult({ ...response, result: state.result! }, json, formatStatusSweepRun)
  },
  'bot status-sweep status': async ({ flags, client, json }) => {
    const { runId, wait } = parseStatusSweepStatusParams(flags)
    if (wait) {
      const { response, state } = await pollStatusSweepToTerminal(client, {
        kind: 'lookup',
        runId
      })
      printResult({ ...response, result: state.result! }, json, formatStatusSweepRun)
      return
    }
    const response = await client.call<ForkStatusSweepRunState>(
      'bots.fork.statusSweepStatus',
      runId ? { runId } : {},
      { timeoutMs: PREVIEW_RPC_TIMEOUT_MS }
    )
    printResult(response, json, formatStatusSweepRunState)
  }
}
