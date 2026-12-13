import {
  getSafeRelativePath,
  hasSafeWorktreeAncestors,
  resolveCanonicalWorktreeRoot
} from '../../../git/worktrees/content-paths/worktree-symlink-detection'

export { hasSafeWorktreeAncestors, resolveCanonicalWorktreeRoot }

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
