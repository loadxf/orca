// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toRuntimeExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { GitStatusEntry } from '../../../../../../shared/git/status/git-status-types'
import type { SourceControlEntryGroups } from '../../../../../../shared/source-control/listing/source-control-section-order'
import type { FlatEntry } from '../listing/use-selection'
import { createCreatePrIntentRunSnapshot } from '../review/create-pr-intent-run-snapshot'
import { createCreatePrIntentRunToken } from '../review/create-pr-intent-flow'
import { useSourceControlDiscardConfirmation } from './use-discard-confirmation'

const mocks = vi.hoisted(() => ({
  bulkStageRuntimeGitPaths: vi.fn(),
  bulkUnstageRuntimeGitPaths: vi.fn(),
  stageRuntimeGitWorktreeScope: vi.fn(),
  toastError: vi.fn()
}))

vi.mock('@/runtime/source-control/git/runtime-git-working-tree-client', () => ({
  bulkStageRuntimeGitPaths: mocks.bulkStageRuntimeGitPaths,
  bulkUnstageRuntimeGitPaths: mocks.bulkUnstageRuntimeGitPaths,
  stageRuntimeGitWorktreeScope: mocks.stageRuntimeGitWorktreeScope
}))
vi.mock('sonner', () => ({
  toast: { error: mocks.toastError }
}))

import { useSourceControlBulkActions } from './use-bulk-actions'

type Deferred = {
  promise: Promise<void>
  resolve: () => void
  reject: (error: Error) => void
}

function createDeferred(): Deferred {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeUnstagedEntry(path: string): GitStatusEntry {
  return {
    path,
    area: 'unstaged',
    status: 'modified'
  }
}

function makeHookProps(args: {
  worktreeId: string
  worktreePath: string
  filePath: string
  activeRepoTarget?: RuntimeClientTarget
  clearSelection: () => void
  refreshActiveGitStatusAfterMutation: () => Promise<void>
}) {
  const entry = makeUnstagedEntry(args.filePath)
  const key = `unstaged::${args.filePath}`
  const flatEntry: FlatEntry = { key, entry, area: 'unstaged' }
  const grouped: SourceControlEntryGroups = {
    staged: [],
    unstaged: [entry],
    untracked: []
  }
  return {
    selectedKeys: new Set([key]),
    flatEntriesByKey: new Map([[key, flatEntry]]),
    activeRepoTarget: args.activeRepoTarget ?? ({ kind: 'local' } as const),
    activeWorktreeId: args.worktreeId,
    worktreePath: args.worktreePath,
    grouped,
    isStatusTruncated: false,
    clearSelection: args.clearSelection,
    refreshActiveGitStatusAfterMutation: args.refreshActiveGitStatusAfterMutation
  }
}

describe('useSourceControlBulkActions cross-worktree concurrency invariants', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('does not clear Worktree B selection or unlock Worktree B bulk execution when stale Worktree A RPC finishes', async () => {
    const deferredA = createDeferred()
    const deferredB = createDeferred()
    mocks.bulkStageRuntimeGitPaths
      .mockImplementationOnce(() => deferredA.promise)
      .mockImplementationOnce(() => deferredB.promise)

    const clearSelection = vi.fn()
    const refreshA = vi.fn(async () => {})
    const refreshB = vi.fn(async () => {})

    const { result, rerender } = renderHook((props) => useSourceControlBulkActions(props), {
      initialProps: makeHookProps({
        worktreeId: 'wt-A',
        worktreePath: '/repo/wt-A',
        filePath: 'a.ts',
        clearSelection,
        refreshActiveGitStatusAfterMutation: refreshA
      })
    })

    // Start bulk stage in Worktree A.
    let opA!: Promise<void>
    act(() => {
      opA = result.current.handleBulkStage()
    })
    expect(result.current.isExecutingBulk).toBe(true)

    // Switch to Worktree B: B must immediately show its own idle state.
    rerender(
      makeHookProps({
        worktreeId: 'wt-B',
        worktreePath: '/repo/wt-B',
        filePath: 'b.ts',
        clearSelection,
        refreshActiveGitStatusAfterMutation: refreshB
      })
    )
    expect(result.current.isExecutingBulk).toBe(false)

    // Start bulk stage in Worktree B.
    let opB!: Promise<void>
    act(() => {
      opB = result.current.handleBulkStage()
    })
    expect(result.current.isExecutingBulk).toBe(true)

    // Now Worktree A's stale RPC completes while Worktree B is active and busy.
    await act(async () => {
      deferredA.resolve()
      await opA
    })

    expect(refreshA).toHaveBeenCalledTimes(1)
    expect(clearSelection).not.toHaveBeenCalled()
    expect(result.current.isExecutingBulk).toBe(true)

    // Now Worktree B's own RPC completes: selection clears and B unlocks.
    await act(async () => {
      deferredB.resolve()
      await opB
    })

    expect(refreshB).toHaveBeenCalledTimes(1)
    expect(clearSelection).toHaveBeenCalledTimes(1)
    expect(result.current.isExecutingBulk).toBe(false)
  })

  it('preserves Worktree A busy state when switching away to Worktree B and back while A is still in flight', async () => {
    const deferredA = createDeferred()
    mocks.bulkStageRuntimeGitPaths.mockImplementationOnce(() => deferredA.promise)

    const clearSelection = vi.fn()
    const refreshA = vi.fn(async () => {})
    const refreshB = vi.fn(async () => {})

    const propsA = makeHookProps({
      worktreeId: 'wt-A',
      worktreePath: '/repo/wt-A',
      filePath: 'a.ts',
      clearSelection,
      refreshActiveGitStatusAfterMutation: refreshA
    })
    const propsB = makeHookProps({
      worktreeId: 'wt-B',
      worktreePath: '/repo/wt-B',
      filePath: 'b.ts',
      clearSelection,
      refreshActiveGitStatusAfterMutation: refreshB
    })

    const { result, rerender } = renderHook((props) => useSourceControlBulkActions(props), {
      initialProps: propsA
    })

    let opA!: Promise<void>
    act(() => {
      opA = result.current.handleBulkStage()
    })
    expect(result.current.isExecutingBulk).toBe(true)

    rerender(propsB)
    expect(result.current.isExecutingBulk).toBe(false)

    rerender(propsA)
    expect(result.current.isExecutingBulk).toBe(true)

    await act(async () => {
      deferredA.resolve()
      await opA
    })

    expect(result.current.isExecutingBulk).toBe(false)
    // Switching away and back invalidates the pre-switch selection lease so new picks in A aren't wiped.
    expect(clearSelection).not.toHaveBeenCalled()
  })

  it('still clears busy state on error without unlocking another active worktree', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const deferredA = createDeferred()
    const deferredB = createDeferred()
    mocks.bulkStageRuntimeGitPaths
      .mockImplementationOnce(() => deferredA.promise)
      .mockImplementationOnce(() => deferredB.promise)

    const clearSelection = vi.fn()
    const refresh = vi.fn(async () => {})

    const { result, rerender } = renderHook((props) => useSourceControlBulkActions(props), {
      initialProps: makeHookProps({
        worktreeId: 'wt-A',
        worktreePath: '/repo/wt-A',
        filePath: 'a.ts',
        clearSelection,
        refreshActiveGitStatusAfterMutation: refresh
      })
    })

    let opA!: Promise<void>
    act(() => {
      opA = result.current.handleBulkStage()
    })

    rerender(
      makeHookProps({
        worktreeId: 'wt-B',
        worktreePath: '/repo/wt-B',
        filePath: 'b.ts',
        clearSelection,
        refreshActiveGitStatusAfterMutation: refresh
      })
    )

    let opB!: Promise<void>
    act(() => {
      opB = result.current.handleBulkStage()
    })
    expect(result.current.isExecutingBulk).toBe(true)

    await act(async () => {
      deferredA.reject(new Error('git index.lock'))
      await opA
    })
    expect(result.current.isExecutingBulk).toBe(true)

    await act(async () => {
      deferredB.reject(new Error('git index.lock B'))
      await opB
    })
    expect(result.current.isExecutingBulk).toBe(false)
    expect(clearSelection).not.toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })

  it('isolates bulk discard and Create PR staging leases across worktrees and local/remote twins', async () => {
    const discardDeferredA = createDeferred()
    const prStageDeferredTwin = createDeferred()
    mocks.bulkStageRuntimeGitPaths.mockImplementationOnce(() => prStageDeferredTwin.promise)

    const clearSelection = vi.fn()
    const refresh = vi.fn(async () => {})
    const discardMany = vi.fn(() => discardDeferredA.promise)
    const discardSingle = vi.fn(async () => {})

    const useCombined = (props: ReturnType<typeof makeHookProps>) => {
      const bulk = useSourceControlBulkActions(props)
      const discard = useSourceControlDiscardConfirmation({
        activeRepoTarget: props.activeRepoTarget,
        activeWorktreeId: props.activeWorktreeId,
        worktreePath: props.worktreePath,
        grouped: props.grouped,
        isExecutingBulk: bulk.isExecutingBulk,
        beginBulkExecution: bulk.beginBulkExecution,
        discardMany,
        discardSingle,
        refreshActiveGitStatusAfterMutation: props.refreshActiveGitStatusAfterMutation
      })
      return { bulk, discard }
    }

    const localProps = makeHookProps({
      worktreeId: 'wt-shared',
      worktreePath: '/repo/shared',
      filePath: 'a.ts',
      activeRepoTarget: { kind: 'local' },
      clearSelection,
      refreshActiveGitStatusAfterMutation: refresh
    })
    const remoteTwinProps = makeHookProps({
      worktreeId: 'wt-shared',
      worktreePath: '/repo/shared',
      filePath: 'b.ts',
      activeRepoTarget: { kind: 'environment', environmentId: 'env-1' },
      clearSelection,
      refreshActiveGitStatusAfterMutation: refresh
    })

    const { result, rerender } = renderHook((props) => useCombined(props), {
      initialProps: localProps
    })

    // Start bulk discard on local copy.
    act(() => {
      result.current.discard.requestDiscardAllInArea('unstaged')
    })
    act(() => {
      result.current.discard.confirmPendingDiscard()
    })
    expect(result.current.bulk.isExecutingBulk).toBe(true)

    // Switch to remote twin with the same worktreeId: must be immediately idle.
    rerender(remoteTwinProps)
    expect(result.current.bulk.isExecutingBulk).toBe(false)

    // Start Create PR staging on remote twin.
    const token = createCreatePrIntentRunToken({
      repoId: 'repo-1',
      worktreeId: 'wt-shared',
      worktreePath: '/repo/shared',
      branch: 'feat/test',
      provider: 'github',
      baseRef: 'main',
      pinnedCopy: {
        worktreeId: 'wt-shared',
        hostId: toRuntimeExecutionHostId('env-1'),
        connectionId: undefined,
        transport: remoteTwinProps.activeRepoTarget
      }
    })
    const snapshot = createCreatePrIntentRunSnapshot({
      beginBulkExecution: result.current.bulk.beginBulkExecution,
      initialEntries: remoteTwinProps.grouped.unstaged,
      initialUpstreamStatus: undefined,
      operationTarget: {
        target: remoteTwinProps.activeRepoTarget,
        worktreeId: 'wt-shared',
        worktreePath: '/repo/shared'
      },
      refreshGitStatusForCreatePrIntent: vi.fn(async () => null),
      runIsCurrent: () => true,
      token
    })
    let prStagePromise!: Promise<boolean>
    act(() => {
      prStagePromise = snapshot.stageLatestIntentPaths()
    })
    expect(result.current.bulk.isExecutingBulk).toBe(true)

    // Local discard finishes while remote twin is active: must neither clear selection nor unlock twin.
    await act(async () => {
      discardDeferredA.resolve()
      await Promise.resolve()
    })
    expect(clearSelection).not.toHaveBeenCalled()
    expect(result.current.bulk.isExecutingBulk).toBe(true)

    // Remote twin Create PR staging finishes: twin unlocks.
    await act(async () => {
      prStageDeferredTwin.resolve()
      await prStagePromise
    })
    expect(result.current.bulk.isExecutingBulk).toBe(false)
  })
})
