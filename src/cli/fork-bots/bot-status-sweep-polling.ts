// Bounded status-sweep poll loop with transient-error retries and runId recovery guidance.
import type {
  ForkStatusSweepRunState,
  ForkStatusSweepStatusInput
} from '../../shared/fork-bots/fork-status-sweep'
import type { HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError, RuntimeRpcFailureError } from '../runtime/connection/types'

const STATUS_POLL_WAIT_MS = 25_000
const STATUS_POLL_RPC_TIMEOUT_MS = 45_000
const STATUS_POLL_MAX_CONSECUTIVE_RETRIES = 3
const STATUS_POLL_RETRY_BASE_MS = 250
const STATUS_POLL_MAX_DURATION_MS = 60 * 60 * 1000
const TRANSIENT_POLL_ERROR_CODES = new Set(['runtime_timeout', 'runtime_unavailable'])
const TRANSIENT_SOCKET_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED'])

export type StatusSweepPollOptions = {
  maxConsecutiveRetries?: number
  retryBaseMs?: number
  maxDurationMs?: number
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

function pollErrorCode(error: unknown): string {
  if (error instanceof RuntimeClientError) {
    return error.code
  }
  if (error instanceof Error) {
    const prefixed = /^([a-z0-9_]+):/i.exec(error.message)?.[1]
    if (prefixed) {
      return prefixed
    }
    if ('code' in error && typeof error.code === 'string' && error.code.length > 0) {
      return error.code
    }
  }
  return 'status_sweep_poll_failed'
}

function isTransientPollError(error: unknown): boolean {
  if (error instanceof RuntimeRpcFailureError) {
    return false
  }
  if (error instanceof RuntimeClientError) {
    return TRANSIENT_POLL_ERROR_CODES.has(error.code)
  }
  if (error instanceof Error) {
    const prefixed = /^([a-z0-9_]+):/i.exec(error.message)?.[1]
    if (prefixed && TRANSIENT_POLL_ERROR_CODES.has(prefixed)) {
      return true
    }
    if (
      'code' in error &&
      typeof error.code === 'string' &&
      TRANSIENT_SOCKET_CODES.has(error.code)
    ) {
      return true
    }
  }
  return false
}

export function statusSweepRecoveryCommand(runId: string): string {
  return `orca bot status-sweep status --run-id ${runId} --wait --json`
}

function wrapPollErrorWithRecovery(error: unknown, runId: string): RuntimeClientError {
  const code = pollErrorCode(error)
  const baseMessage = error instanceof Error ? error.message : String(error)
  const missingRun = code === 'status_sweep_run_not_found'
  const recoveryCommand = statusSweepRecoveryCommand(runId)
  const data: Record<string, unknown> = missingRun
    ? { runId }
    : {
        runId,
        recoveryCommand,
        nextSteps: [recoveryCommand]
      }
  if (
    error instanceof RuntimeClientError &&
    typeof error.data === 'object' &&
    error.data !== null &&
    !Array.isArray(error.data)
  ) {
    for (const [key, value] of Object.entries(error.data)) {
      if (!(key in data)) {
        data[key] = value
      }
    }
  }
  return new RuntimeClientError(
    code,
    missingRun
      ? `${baseMessage} (status sweep run ${runId} is no longer tracked by this host; start a new sweep if needed)`
      : `${baseMessage} (status sweep run ${runId} may still be running; recover with: ${recoveryCommand})`,
    data
  )
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function pollStatusSweepToTerminal(
  client: HandlerContext['client'],
  initial:
    | {
        kind: 'started'
        response: Awaited<ReturnType<HandlerContext['client']['call']>> & {
          result: ForkStatusSweepRunState
        }
      }
    | { kind: 'lookup'; runId?: string },
  options: StatusSweepPollOptions = {}
): Promise<{
  response: Awaited<ReturnType<HandlerContext['client']['call']>>
  state: ForkStatusSweepRunState
}> {
  const maxRetries = options.maxConsecutiveRetries ?? STATUS_POLL_MAX_CONSECUTIVE_RETRIES
  const retryBaseMs = options.retryBaseMs ?? STATUS_POLL_RETRY_BASE_MS
  const maxDurationMs = options.maxDurationMs ?? STATUS_POLL_MAX_DURATION_MS
  const sleep = options.sleep ?? defaultSleep
  const now = options.now ?? Date.now
  const deadline = now() + maxDurationMs

  let knownRunId: string | undefined =
    initial.kind === 'started' ? initial.response.result.runId : initial.runId

  const callStatusWithRetry = async (
    params: ForkStatusSweepStatusInput
  ): Promise<
    Awaited<ReturnType<HandlerContext['client']['call']>> & { result: ForkStatusSweepRunState }
  > => {
    let consecutiveFailures = 0
    for (;;) {
      if (now() >= deadline) {
        const timeoutError = new RuntimeClientError(
          'runtime_timeout',
          `Status sweep polling exceeded ${Math.round(maxDurationMs / 1000)}s deadline.`
        )
        throw knownRunId ? wrapPollErrorWithRecovery(timeoutError, knownRunId) : timeoutError
      }
      try {
        return await client.call<ForkStatusSweepRunState>('bots.fork.statusSweepStatus', params, {
          timeoutMs: STATUS_POLL_RPC_TIMEOUT_MS
        })
      } catch (error) {
        consecutiveFailures += 1
        const remainingMs = deadline - now()
        if (isTransientPollError(error) && consecutiveFailures <= maxRetries && remainingMs > 0) {
          const delayMs = Math.min(retryBaseMs * 2 ** (consecutiveFailures - 1), remainingMs)
          if (delayMs > 0) {
            await sleep(delayMs)
          }
          continue
        }
        throw knownRunId ? wrapPollErrorWithRecovery(error, knownRunId) : error
      }
    }
  }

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
    const fetched = await callStatusWithRetry(params)
    lastResponse = fetched
    state = fetched.result
    knownRunId = state.runId
  }
  while (state.status === 'running') {
    knownRunId = state.runId
    const polled = await callStatusWithRetry({
      runId: state.runId,
      afterRevision: state.revision,
      waitMs: STATUS_POLL_WAIT_MS
    })
    lastResponse = polled
    state = polled.result
  }
  if (state.status === 'failed') {
    throw new RuntimeClientError(
      state.error?.code ?? 'status_sweep_failed',
      state.error?.message ?? `Status sweep run ${state.runId} failed.`,
      { runId: state.runId }
    )
  }
  if (state.status !== 'completed' || !state.result) {
    throw new RuntimeClientError(
      'status_sweep_incomplete',
      `Status sweep run ${state.runId} ended in unexpected state (${state.status}) without a report.`,
      { runId: state.runId, recoveryCommand: statusSweepRecoveryCommand(state.runId) }
    )
  }
  return {
    response: lastResponse,
    state
  }
}
