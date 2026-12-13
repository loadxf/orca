// Canonical path normalization and containment checks for bot home file guards (zero sync fs).
import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, resolve } from 'node:path'
import {
  isPathInsideOrEqual,
  isWindowsAbsolutePathLike,
  resolveRuntimePath
} from '../../shared/file-access/cross-platform-path'

const RELATIVE_PATH_FIELDS = [
  'relativePath',
  'entryRelativePath',
  'implicitRootRelativePath',
  'oldRelativePath',
  'newRelativePath',
  'sourceRelativePath',
  'destinationRelativePath',
  'tempRelativePath',
  'finalRelativePath'
] as const

const RELATIVE_PATH_LIST_FIELDS = ['relativePaths', 'authorizedRootRelativePaths'] as const

function fieldOf(params: unknown, key: string): unknown {
  return typeof params === 'object' && params !== null
    ? Object.getOwnPropertyDescriptor(params, key)?.value
    : undefined
}

/** Strips Windows extended-length prefixes (`\\?\`, `\\?\UNC\`, and forward-slash forms). */
export function stripWindowsExtendedPrefix(path: string): string {
  if (/^[\\/]{2}\?[\\/]UNC[\\/]/i.test(path)) {
    return `\\\\${path.slice(8)}`
  }
  if (/^[\\/]{2}\?[\\/][A-Za-z]:(?:[\\/]|$)/.test(path)) {
    return path.slice(4)
  }
  return path
}

function stripLoopbackUriPrefix(path: string): string {
  if (/^file:\/\//i.test(path)) {
    const withoutScheme = path.replace(/^file:\/\/(?:localhost)?/i, '')
    return /^\/[A-Za-z]:[\\/]/.test(withoutScheme) ? withoutScheme.slice(1) : withoutScheme
  }
  const loopback = /^\/\/(?:localhost|127\.0\.0\.1|::1)([\\/].*)$/i.exec(path)
  if (!loopback) {
    return path
  }
  const tail = loopback[1]!
  return /^\/[A-Za-z]:[\\/]/.test(tail) ? tail.slice(1) : tail
}

function pushUnique(list: string[], value: string): void {
  if (value.length > 0 && !list.includes(value)) {
    list.push(value)
  }
}

/** Lexical normalized forms of a path across POSIX and Windows spellings. */
export function lexicalPathVariants(rawPath: string): string[] {
  const cleaned = stripWindowsExtendedPrefix(rawPath)
  const variants: string[] = []
  pushUnique(variants, cleaned)
  if (isWindowsAbsolutePathLike(cleaned)) {
    pushUnique(variants, resolveRuntimePath('', cleaned, 'windows'))
  } else if (cleaned.startsWith('/')) {
    pushUnique(variants, resolveRuntimePath('', cleaned, 'posix'))
  }
  if (isAbsolute(cleaned)) {
    pushUnique(variants, resolve(cleaned))
  }
  return variants
}

/** Where `files.browseServerDir` resolves `rawPath`; null for null bytes or Windows drive listings. */
export function resolveServerBrowseTarget(
  rawPath: string,
  homeDir: string = homedir(),
  platform: NodeJS.Platform = process.platform
): string | null {
  const trimmed = rawPath.trim() || '~'
  if (trimmed.includes('\0') || (platform === 'win32' && /^[\\/]+$/.test(trimmed))) {
    return null
  }
  const cleaned = stripWindowsExtendedPrefix(trimmed)
  if (cleaned === '~') {
    return resolve(homeDir)
  }
  if (/^~[\\/]/.test(cleaned)) {
    return resolve(homeDir, cleaned.slice(2))
  }
  if (isAbsolute(cleaned)) {
    return resolve(cleaned)
  }
  if (isWindowsAbsolutePathLike(cleaned)) {
    return resolveRuntimePath('', cleaned, 'windows')
  }
  return resolve(homeDir, cleaned)
}

/** Whether a server-browse path lands inside (or at) `home` lexically. */
export function browseTargetInsideHome(
  rawPath: string,
  home: string,
  homeDir: string = homedir(),
  platform: NodeJS.Platform = process.platform
): boolean {
  const candidate = resolveServerBrowseTarget(rawPath, homeDir, platform)
  if (!candidate) {
    return false
  }
  return variantsInsideHome(lexicalPathVariants(home), lexicalPathVariants(candidate))
}

/** Resolves a target path against `basePath` without anchoring mocked POSIX paths to a Windows drive. */
export function resolveCandidateAgainstBase(basePath: string, targetPath: string): string {
  const cleanedBase = stripWindowsExtendedPrefix(basePath)
  const cleanedTarget = stripWindowsExtendedPrefix(targetPath)
  if (isAbsolute(cleanedTarget) || isWindowsAbsolutePathLike(cleanedTarget)) {
    return cleanedTarget
  }
  if (
    isAbsolute(cleanedBase) &&
    !isWindowsAbsolutePathLike(cleanedBase) &&
    process.platform === 'win32'
  ) {
    return resolveRuntimePath(cleanedBase, cleanedTarget, 'posix')
  }
  return isAbsolute(cleanedBase)
    ? resolve(cleanedBase, cleanedTarget)
    : resolveRuntimePath(cleanedBase, cleanedTarget)
}

function expandLocalOrTildePath(
  rawPath: string,
  basePath?: string,
  homeDir: string = homedir()
): string | null {
  const trimmed = rawPath.trim()
  if (!trimmed || trimmed.includes('\0')) {
    return null
  }
  const cleaned = stripWindowsExtendedPrefix(stripLoopbackUriPrefix(trimmed))
  if (cleaned === '~') {
    return resolve(homeDir)
  }
  if (/^~[\\/]/.test(cleaned)) {
    return resolve(homeDir, cleaned.slice(2))
  }
  if (isAbsolute(cleaned) || isWindowsAbsolutePathLike(cleaned) || cleaned.startsWith('/')) {
    return cleaned
  }
  return basePath ? resolveCandidateAgainstBase(basePath, cleaned) : null
}

/** Lexical home-containment check for synchronous guards (no sync fs). */
export function localPathInsideHomeLexical(
  rawPath: string,
  home: string,
  basePath?: string,
  homeDir: string = homedir()
): boolean {
  const candidate = expandLocalOrTildePath(rawPath, basePath, homeDir)
  return (
    candidate !== null &&
    variantsInsideHome(lexicalPathVariants(home), lexicalPathVariants(candidate))
  )
}

/** Async canonicalization via `realpath`, walking up to the deepest existing ancestor for missing leaves. */
export async function canonicalizePath(targetPath: string): Promise<string | null> {
  const cleaned = stripWindowsExtendedPrefix(targetPath)
  if (!isAbsolute(cleaned)) {
    return null
  }
  const resolved = resolve(cleaned)
  const direct = await realpath(resolved).catch(() => null)
  if (direct !== null) {
    return stripWindowsExtendedPrefix(direct)
  }
  const tail: string[] = []
  let cursor = resolved
  for (;;) {
    const parent = dirname(cursor)
    if (parent === cursor) {
      return null
    }
    tail.push(basename(cursor))
    cursor = parent
    const realAncestor = await realpath(cursor).catch(() => null)
    if (realAncestor !== null) {
      return stripWindowsExtendedPrefix(
        resolve(stripWindowsExtendedPrefix(realAncestor), ...tail.toReversed())
      )
    }
  }
}

/** Both lexical and async-canonicalized path variants for symlink-safe containment checks. */
export async function pathVariantsAsync(targetPath: string): Promise<string[]> {
  const variants = lexicalPathVariants(targetPath)
  const canonical = await canonicalizePath(targetPath)
  if (canonical) {
    for (const variant of lexicalPathVariants(canonical)) {
      pushUnique(variants, variant)
    }
  }
  return variants
}

export function variantsInsideHome(
  homeVariants: readonly string[],
  candidateVariants: readonly string[]
): boolean {
  return homeVariants.some((root) =>
    candidateVariants.some((target) => isPathInsideOrEqual(root, target))
  )
}

export function variantsOverlapHome(
  homeVariants: readonly string[],
  worktreeVariants: readonly string[]
): boolean {
  return homeVariants.some((root) =>
    worktreeVariants.some(
      (target) => isPathInsideOrEqual(root, target) || isPathInsideOrEqual(target, root)
    )
  )
}

export async function browseTargetInsideHomeResolved(
  rawPath: string,
  homeVariants: readonly string[]
): Promise<boolean> {
  const candidate = resolveServerBrowseTarget(rawPath)
  if (!candidate) {
    return false
  }
  return variantsInsideHome(homeVariants, await pathVariantsAsync(candidate))
}

/** All local file target paths named by a `files.*` RPC call (named absolute paths + worktree-relative targets). */
export function extractFileTargetPaths(
  method: string,
  params: unknown,
  worktreePath: string
): string[] {
  if (typeof params !== 'object' || params === null) {
    return []
  }
  const targets: string[] = []
  const absolutePath = fieldOf(params, 'absolutePath')
  if (typeof absolutePath === 'string' && absolutePath.length > 0) {
    pushUnique(targets, stripWindowsExtendedPrefix(absolutePath))
  }
  if (method === 'files.readChatImage') {
    const imagePath = fieldOf(params, 'path')
    if (typeof imagePath === 'string' && imagePath.length > 0) {
      pushUnique(targets, resolveCandidateAgainstBase(worktreePath, imagePath))
    }
  }
  if (method === 'files.resolveTerminalPath') {
    const cwd = fieldOf(params, 'cwd')
    const resolvedCwd = typeof cwd === 'string' ? expandLocalOrTildePath(cwd, worktreePath) : null
    if (resolvedCwd) {
      pushUnique(targets, resolvedCwd)
    }
    const pathText = fieldOf(params, 'pathText')
    const resolvedText =
      typeof pathText === 'string'
        ? expandLocalOrTildePath(pathText, resolvedCwd ?? worktreePath)
        : null
    if (resolvedText) {
      pushUnique(targets, resolvedText)
    }
  }
  for (const field of RELATIVE_PATH_FIELDS) {
    const value = fieldOf(params, field)
    if (typeof value === 'string' && value.length > 0) {
      pushUnique(targets, resolveCandidateAgainstBase(worktreePath, value))
    }
  }
  for (const field of RELATIVE_PATH_LIST_FIELDS) {
    const value = fieldOf(params, field)
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string' && item.length > 0) {
          pushUnique(targets, resolveCandidateAgainstBase(worktreePath, item))
        }
      }
    }
  }
  return targets
}
