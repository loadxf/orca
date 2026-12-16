// Tracked host-side status sweep runs: prevents overlapping duplicate sweeps and preserves
// complete per-chat reports across bounded poll/wait RPCs.
import { randomUUID } from 'node:crypto'
import {
  STATUS_SWEEP_MAX_WAIT_MS,
  type ForkStatusSweepRunInput,
  type ForkStatusSweepRunProgress,
  type ForkStatusSweepRunResult,
  type ForkStatusSweepRunState,
  type ForkStatusSweepStatusInput
} from '../../shared/fork-bots/fork-status-sweep'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { willyDeferredBusinessCompletion } from '../fork-assistant/willy-owner-authority'
import type { ForkCaller } from './fork-caller'
import {
  assertStatusSweepAuthorized,
  runStatusSweep,
  runtimeStatusSweepDeps,
  type StatusSweepDeps
} from './fork-status-sweep'

export const STATUS_SWEEP_ALREADY_RUNNING = 'status_sweep_already_running'
export const STATUS_SWEEP_RUN_NOT_FOUND = 'status_sweep_run_not_found'

const MAX_RETAINED_RUNS = 20

type TrackedSweepRun = {
  state: ForkStatusSweepRunState
  waiters: Set<() => void>
  promise: Promise<ForkStatusSweepRunResult>
}

function errorCodeOf(message: string, fallback: string): string {
  const match = /^([a-z0-9_]+):/i.exec(message)
  return match?.[1] ?? fallback
}

function snapshotOf(state: ForkStatusSweepRunState): ForkStatusSweepRunState {
  return {
    ...state,
    caller: { ...state.caller },
    progress: { ...state.progress },
    ...(state.error ? { error: { ...state.error } } : {})
  }
}

function sweepResultForCaller(result: ForkStatusSweepRunResult, caller: ForkCaller) {
  if (caller.kind !== 'bot') {
    return result
  }
  return {
    ...result,
    chats: result.chats.map(({ openItems: _openItems, reviewEvidence, ...chat }) => ({
      ...chat,
      ...(reviewEvidence && {
        reviewEvidence: {
          promptKind: reviewEvidence.promptKind,
          verdict: reviewEvidence.verdict,
          confirmedNoOpenWork: reviewEvidence.confirmedNoOpenWork,
          reply: ''
        }
      })
    }))
  }
}

export class StatusSweepRunRegistry {
  private activeRunId: string | null = null
  private latestRunId: string | null = null
  private readonly runs = new Map<string, TrackedSweepRun>()

  private readonly maxRetained: number

  constructor(maxRetained = MAX_RETAINED_RUNS) {
    this.maxRetained = maxRetained
  }

  start(
    runtime: OrcaRuntimeService,
    caller: ForkCaller,
    input: ForkStatusSweepRunInput = {},
    deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime),
    method: 'bots.fork.runStatusSweep' | 'bots.fork.startStatusSweep' = 'bots.fork.startStatusSweep'
  ): ForkStatusSweepRunState {
    const authorized = assertStatusSweepAuthorized(caller, deps, method)
    if (this.activeRunId !== null) {
      const activeId = this.activeRunId
      throw new Error(
        `${STATUS_SWEEP_ALREADY_RUNNING}: status sweep run ${activeId} is already in progress. Inspect or wait on it with \`orca bot status-sweep status --run-id ${activeId} --wait\`.`
      )
    }

    const runId = randomUUID()
    const waiters = new Set<() => void>()
    const state: ForkStatusSweepRunState = {
      runId,
      status: 'running',
      revision: 1,
      startedAt: deps.now(),
      finishedAt: null,
      caller: authorized,
      progress: { completed: 0, total: null, dispatched: 0 }
    }

    const wakeWaiters = (): void => {
      for (const wake of waiters) {
        wake()
      }
      waiters.clear()
    }

    const onProgress = (progress: ForkStatusSweepRunProgress): void => {
      if (state.status !== 'running') {
        return
      }
      state.progress = { ...progress }
      state.revision += 1
      wakeWaiters()
    }

    const promise = runStatusSweep(runtime, caller, input, deps, {
      method,
      runId,
      onProgress
    }).then(
      (result) => {
        state.status = 'completed'
        state.finishedAt = result.finishedAt
        state.progress = {
          completed: result.counts.totalAccounted,
          total: result.inventory.totalSeen,
          dispatched: result.counts.dispatched
        }
        state.result = result
        state.revision += 1
        if (this.activeRunId === runId) {
          this.activeRunId = null
        }
        wakeWaiters()
        return result
      },
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        state.status = 'failed'
        state.finishedAt = deps.now()
        state.error = {
          code: errorCodeOf(message, 'status_sweep_failed'),
          message
        }
        state.revision += 1
        if (this.activeRunId === runId) {
          this.activeRunId = null
        }
        wakeWaiters()
        throw error
      }
    )
    // Callers using start()+status() read errors via status(); suppress unhandled rejection warnings.
    void promise.catch(() => undefined)
    if (method === 'bots.fork.startStatusSweep') {
      const complete = willyDeferredBusinessCompletion(caller, method)
      if (complete) {
        void promise
          .then(
            () => complete('succeeded'),
            () => complete('failed')
          )
          .catch((error: unknown) => {
            console.warn('[bots] Could not save the verified status sweep outcome.', error)
          })
      }
    }

    const entry: TrackedSweepRun = { state, waiters, promise }
    this.activeRunId = runId
    this.latestRunId = runId
    this.runs.set(runId, entry)
    this.pruneOldRuns()

    return snapshotOf(entry.state)
  }

  /** Runs a status sweep synchronously while enforcing the single-active-run registry invariant. */
  async run(
    runtime: OrcaRuntimeService,
    caller: ForkCaller,
    input: ForkStatusSweepRunInput = {},
    deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime)
  ): Promise<ForkStatusSweepRunResult> {
    const started = this.start(runtime, caller, input, deps, 'bots.fork.runStatusSweep')
    const entry = this.runs.get(started.runId)
    if (!entry) {
      throw new Error(`${STATUS_SWEEP_RUN_NOT_FOUND}: status sweep run ${started.runId} not found.`)
    }
    return sweepResultForCaller(await entry.promise, caller)
  }

  async status(
    runtime: OrcaRuntimeService,
    caller: ForkCaller,
    input: ForkStatusSweepStatusInput = {},
    deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime),
    signal?: AbortSignal
  ): Promise<ForkStatusSweepRunState> {
    const method = 'bots.fork.statusSweepStatus'
    assertStatusSweepAuthorized(caller, deps, method)
    const targetRunId = input.runId ?? this.activeRunId ?? this.latestRunId
    const entry = targetRunId ? this.runs.get(targetRunId) : undefined
    if (!entry) {
      throw new Error(
        `${STATUS_SWEEP_RUN_NOT_FOUND}: no status sweep run found${input.runId ? ` for id ${input.runId}` : ''}.`
      )
    }

    const waitMs = Math.min(STATUS_SWEEP_MAX_WAIT_MS, Math.max(0, input.waitMs ?? 0))
    const shouldWait =
      entry.state.status === 'running' &&
      waitMs > 0 &&
      (input.afterRevision === undefined || entry.state.revision <= input.afterRevision) &&
      !signal?.aborted

    if (shouldWait) {
      await new Promise<void>((resolve) => {
        let settled = false
        let timer: ReturnType<typeof setTimeout> | undefined
        const finish = (): void => {
          if (settled) {
            return
          }
          settled = true
          if (timer !== undefined) {
            clearTimeout(timer)
          }
          entry.waiters.delete(finish)
          signal?.removeEventListener('abort', finish)
          resolve()
        }
        entry.waiters.add(finish)
        signal?.addEventListener('abort', finish, { once: true })
        timer = setTimeout(finish, waitMs)
      })
    }

    assertStatusSweepAuthorized(caller, deps, method)
    const state = snapshotOf(entry.state)
    if (state.result) {
      state.result = sweepResultForCaller(state.result, caller)
    }
    return state
  }

  private pruneOldRuns(): void {
    if (this.runs.size <= this.maxRetained) {
      return
    }
    for (const [id, entry] of this.runs) {
      if (this.runs.size <= this.maxRetained) {
        break
      }
      if (id === this.activeRunId || entry.state.status === 'running') {
        continue
      }
      this.runs.delete(id)
    }
  }
}

const defaultRegistry = new StatusSweepRunRegistry()

export function createStatusSweepRunRegistry(maxRetained?: number): StatusSweepRunRegistry {
  return new StatusSweepRunRegistry(maxRetained)
}

export function runTrackedStatusSweep(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  input: ForkStatusSweepRunInput = {},
  deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime),
  registry: StatusSweepRunRegistry = defaultRegistry
): Promise<ForkStatusSweepRunResult> {
  return registry.run(runtime, caller, input, deps)
}

export function startStatusSweepRun(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  input: ForkStatusSweepRunInput = {},
  deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime),
  registry: StatusSweepRunRegistry = defaultRegistry
): ForkStatusSweepRunState {
  return registry.start(runtime, caller, input, deps)
}

export function getStatusSweepRun(
  runtime: OrcaRuntimeService,
  caller: ForkCaller,
  input: ForkStatusSweepStatusInput = {},
  deps: StatusSweepDeps = runtimeStatusSweepDeps(runtime),
  signal?: AbortSignal,
  registry: StatusSweepRunRegistry = defaultRegistry
): Promise<ForkStatusSweepRunState> {
  return registry.status(runtime, caller, input, deps, signal)
}
