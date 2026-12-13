import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type BulkExecutionCounts = Readonly<Record<string, number>>

export type BulkExecutionLease = {
  /** Clears selection only while the panel remains on the operation's originating worktree. */
  clearSelectionIfCurrent: () => void
  /** Idempotently releases this operation's in-flight busy count on its originating worktree. */
  finish: () => void
}

export type BeginBulkExecution = (
  worktreeId: string | null,
  target?: RuntimeClientTarget | null,
  fallbackPath?: string | null
) => BulkExecutionLease

export function bulkExecutionScopeKey(
  worktreeId: string | null,
  target?: RuntimeClientTarget | null,
  fallbackPath?: string | null
): string | null {
  const identity = worktreeId ?? (fallbackPath ? `path:${fallbackPath}` : null)
  if (!identity) {
    return null
  }
  const targetKey = target?.kind === 'environment' ? `env:${target.environmentId}` : 'local'
  return `${targetKey}::${identity}`
}

export function incrementBulkExecution(
  counts: BulkExecutionCounts,
  scopeKey: string | null
): BulkExecutionCounts {
  if (!scopeKey) {
    return counts
  }
  return { ...counts, [scopeKey]: (counts[scopeKey] ?? 0) + 1 }
}

export function decrementBulkExecution(
  counts: BulkExecutionCounts,
  scopeKey: string | null
): BulkExecutionCounts {
  if (!scopeKey || !(scopeKey in counts)) {
    return counts
  }
  const nextCount = (counts[scopeKey] ?? 0) - 1
  if (nextCount <= 0) {
    const next = { ...counts }
    delete next[scopeKey]
    return next
  }
  return { ...counts, [scopeKey]: nextCount }
}

export function isWorktreeExecutingBulk(
  counts: BulkExecutionCounts,
  scopeKey: string | null
): boolean {
  return scopeKey !== null && (counts[scopeKey] ?? 0) > 0
}

export function useBulkExecutionState({
  activeWorktreeId,
  activeRepoTarget,
  worktreePath,
  clearSelection
}: {
  activeWorktreeId: string | null
  activeRepoTarget: RuntimeClientTarget | null
  worktreePath: string | null
  clearSelection: () => void
}): {
  isExecutingBulk: boolean
  beginBulkExecution: BeginBulkExecution
} {
  const [counts, setCounts] = useState<BulkExecutionCounts>({})
  const currentScopeKey = bulkExecutionScopeKey(activeWorktreeId, activeRepoTarget, worktreePath)
  const isExecutingBulk = isWorktreeExecutingBulk(counts, currentScopeKey)
  const activeScopeRef = useRef<{ scopeKey: string | null; generation: number }>({
    scopeKey: currentScopeKey,
    generation: 0
  })

  useLayoutEffect(() => {
    if (activeScopeRef.current.scopeKey !== currentScopeKey) {
      activeScopeRef.current = {
        scopeKey: currentScopeKey,
        generation: activeScopeRef.current.generation + 1
      }
    }
  }, [currentScopeKey])

  const beginBulkExecution: BeginBulkExecution = useCallback(
    (worktreeId, target, fallbackPath) => {
      const originScopeKey = bulkExecutionScopeKey(worktreeId, target, fallbackPath)
      const originGeneration = activeScopeRef.current.generation
      let released = false
      if (originScopeKey) {
        setCounts((prev) => incrementBulkExecution(prev, originScopeKey))
      }
      return {
        clearSelectionIfCurrent: () => {
          if (
            originScopeKey !== null &&
            activeScopeRef.current.scopeKey === originScopeKey &&
            activeScopeRef.current.generation === originGeneration
          ) {
            clearSelection()
          }
        },
        finish: () => {
          if (released) {
            return
          }
          released = true
          if (originScopeKey) {
            setCounts((prev) => decrementBulkExecution(prev, originScopeKey))
          }
        }
      }
    },
    [clearSelection]
  )

  return { isExecutingBulk, beginBulkExecution }
}
