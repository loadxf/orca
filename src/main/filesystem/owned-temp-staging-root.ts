import { isSafeOwnedDirectory } from '../../shared/secure-storage/owned-private-directory'

import { lstat, mkdir } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { removeTree } from '../../shared/file-write/windows-transient-lock-removal'
import { openDirectory, type DirectoryHandle } from '../../shared/open-directory'

const SWEEP_CONCURRENCY = 8

type CleanupResult = 'failed' | 'fresh' | 'ignored' | 'removed'

export type OwnedDirectorySweepResult = {
  complete: boolean
  hasFailures: boolean
  hasFreshDirectories: boolean
}

/** Per-user, so one account cannot hand another a root it controls in a shared temp dir. */
export function getOwnedTempStagingRoot(tempRoot: string, rootName: string): string {
  const uidSuffix = typeof process.getuid === 'function' ? `-${process.getuid()}` : ''
  return join(tempRoot, `${rootName}${uidSuffix}`)
}

/** Create the root if needed; false when what is there is not a private directory we own. */
export async function ensureOwnedTempStagingRoot(stagingRoot: string): Promise<boolean> {
  await mkdir(stagingRoot, { recursive: true, mode: 0o700 })
  return isSafeOwnedDirectory(await lstat(stagingRoot))
}

function isAlreadyExistsError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST'
}

/** True only when `directory` exists and is a non-symlink directory privately owned by this user. */
export async function isSafeOwnedDirectoryPath(directory: string): Promise<boolean> {
  try {
    return isSafeOwnedDirectory(await lstat(directory))
  } catch {
    return false
  }
}

async function ensureOwnedDirectoryNode(
  directory: string,
  allowRecursiveCreate: boolean
): Promise<boolean> {
  try {
    return isSafeOwnedDirectory(await lstat(directory))
  } catch (error) {
    if (!isMissingPathError(error)) {
      return false
    }
  }
  try {
    await mkdir(directory, { recursive: allowRecursiveCreate, mode: 0o700 })
  } catch (error) {
    if (!isAlreadyExistsError(error)) {
      return false
    }
  }
  return await isSafeOwnedDirectoryPath(directory)
}

/** True only when `root` and every descendant segment already exist as safe owned directories. */
export async function verifyOwnedDirectoryChain(
  root: string,
  segments: readonly string[] = []
): Promise<boolean> {
  if (!(await isSafeOwnedDirectoryPath(root))) {
    return false
  }
  let current = root
  for (const segment of segments) {
    const next = join(current, segment)
    if (!isDirectChild(current, next) || !(await isSafeOwnedDirectoryPath(next))) {
      return false
    }
    current = next
  }
  return true
}

/** Verify or create `root` and each descendant segment one level at a time without following symlinks. */
export async function ensureOwnedDirectoryChain(
  root: string,
  segments: readonly string[] = []
): Promise<boolean> {
  if (!(await ensureOwnedDirectoryNode(root, true))) {
    return false
  }
  let current = root
  for (const segment of segments) {
    const next = join(current, segment)
    if (!isDirectChild(current, next) || !(await ensureOwnedDirectoryNode(next, false))) {
      return false
    }
    current = next
  }
  return true
}

/** Remove a child directory only when `root` and every segment along the path are safe owned directories. */
export async function removeOwnedDirectoryChild(
  root: string,
  segments: readonly string[]
): Promise<boolean> {
  if (segments.length === 0 || !(await verifyOwnedDirectoryChain(root, segments))) {
    return false
  }
  await removeOwnedDirectory(join(root, ...segments))
  return true
}

/** Anchor a staging subdirectory under its owned ancestor when it is a direct child. */
export function resolveOwnedStagingChain(
  stagingRoot: string,
  ownedAncestorRoot?: string
): { root: string; segments: readonly string[] } {
  if (ownedAncestorRoot && isDirectChild(ownedAncestorRoot, stagingRoot)) {
    return { root: ownedAncestorRoot, segments: [basename(stagingRoot)] }
  }
  return { root: stagingRoot, segments: [] }
}

export function isDirectChild(parent: string, candidate: string): boolean {
  return dirname(resolve(candidate)) === resolve(parent)
}

export function isMissingPathError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

/** Remove owned child directories of `root` whose mtime is at least `ttlMs` old. */
export async function sweepExpiredOwnedDirectories(
  root: string,
  options: {
    nowMs: number
    ttlMs: number
    ownsEntry: (name: string) => boolean
    entryLimit?: number
  }
): Promise<OwnedDirectorySweepResult> {
  const entryLimit = options.entryLimit ?? Number.POSITIVE_INFINITY
  let rootDir: DirectoryHandle
  try {
    rootDir = await openDirectory(root)
  } catch {
    return { complete: false, hasFailures: false, hasFreshDirectories: false }
  }

  let complete = true
  let entriesVisited = 0
  let hasFailures = false
  let hasFreshDirectories = false
  const pending = new Set<Promise<void>>()
  try {
    for await (const entry of rootDir) {
      entriesVisited += 1
      if (entry.isDirectory() && options.ownsEntry(entry.name)) {
        const candidate = join(root, entry.name)
        if (isDirectChild(root, candidate)) {
          const cleanup = cleanupDirectory(candidate, options.nowMs, options.ttlMs).then(
            (result) => {
              hasFailures ||= result === 'failed'
              hasFreshDirectories ||= result === 'fresh'
            }
          )
          pending.add(cleanup)
          void cleanup.finally(() => pending.delete(cleanup))
          if (pending.size >= SWEEP_CONCURRENCY) {
            await Promise.race(pending)
          }
        }
      }
      if (entriesVisited >= entryLimit) {
        break
      }
    }
  } catch {
    complete = false
  } finally {
    await rootDir.close().catch(() => undefined)
  }
  await Promise.all(pending)
  return { complete, hasFailures, hasFreshDirectories }
}

export async function removeOwnedDirectory(directory: string): Promise<void> {
  await removeTree(directory)
}

async function cleanupDirectory(
  directory: string,
  nowMs: number,
  ttlMs: number
): Promise<CleanupResult> {
  try {
    const directoryStats = await lstat(directory)
    if (!isSafeOwnedDirectory(directoryStats)) {
      return 'ignored'
    }
    if (nowMs - directoryStats.mtimeMs < ttlMs) {
      return 'fresh'
    }
    await removeOwnedDirectory(directory)
    return 'removed'
  } catch (error) {
    return isMissingPathError(error) ? 'ignored' : 'failed'
  }
}
