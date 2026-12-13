import { lstat, realpath } from 'node:fs/promises'
import { resolve } from 'node:path'
import { getSafeRelativePath } from '../../../git/worktrees/content-paths/worktree-symlink-detection'
import { isDescendantOrEqual } from '../../../filesystem/local-file-io/filesystem-path-containment'

export async function resolveCanonicalWorktreeRoot(worktreePath: string): Promise<string | null> {
  try {
    return resolve(await realpath(worktreePath))
  } catch {
    return null
  }
}

export async function hasSafeWorktreeAncestors(
  worktreePath: string,
  safeRelPath: string,
  canonicalWorktreePath: string
): Promise<boolean> {
  const resolvedWorktree = resolve(worktreePath)
  // Reject symlinked ancestors below worktreePath while allowing symlinked prefixes above it (e.g. /var -> /private/var).
  const ancestorSegments = safeRelPath.split('/').slice(0, -1)
  let current = resolvedWorktree
  let nearestExisting = resolvedWorktree

  for (const segment of ancestorSegments) {
    current = resolve(current, segment)
    try {
      const stats = await lstat(current)
      if (stats.isSymbolicLink() || !stats.isDirectory()) {
        return false
      }
      nearestExisting = current
    } catch (error) {
      if ((error as NodeJS.ErrnoException | null)?.code === 'ENOENT') {
        break
      }
      return false
    }
  }

  try {
    const realNearestExisting = resolve(await realpath(nearestExisting))
    return isDescendantOrEqual(realNearestExisting, canonicalWorktreePath)
  } catch {
    return false
  }
}

export async function* iterateContainedWorktreePaths(
  worktreePath: string,
  paths: readonly string[],
  warnOnUnavailableOrLexical: boolean
): AsyncGenerator<string> {
  if (paths.length === 0) {
    return
  }
  const canonicalWorktreePath = await resolveCanonicalWorktreeRoot(worktreePath)
  if (!canonicalWorktreePath) {
    if (warnOnUnavailableOrLexical) {
      console.warn(
        `[worktree-symlinks] Skipping materialization for unavailable worktree "${worktreePath}"`
      )
    }
    return
  }
  for (const rawPath of paths) {
    const safePath = getSafeRelativePath(rawPath)
    if (!safePath.safe) {
      if (warnOnUnavailableOrLexical) {
        console.warn(`[worktree-symlinks] Skipping unsafe path "${rawPath}"`)
      }
      continue
    }
    if (!(await hasSafeWorktreeAncestors(worktreePath, safePath.rel, canonicalWorktreePath))) {
      console.warn(`[worktree-symlinks] Skipping path with unsafe ancestor "${rawPath}"`)
      continue
    }
    yield safePath.rel
  }
}
