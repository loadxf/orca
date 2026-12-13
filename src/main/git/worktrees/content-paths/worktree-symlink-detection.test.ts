import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findExistingWorktreeSymlinkPaths, getSafeRelativePath } from './worktree-symlink-detection'

describe('getSafeRelativePath', () => {
  it('rejects Windows drive-qualified entries, including drive-relative, on any host', () => {
    expect(getSafeRelativePath('C:\\Windows\\Temp')).toEqual({ safe: false })
    expect(getSafeRelativePath('C:/Windows/Temp')).toEqual({ safe: false })
    expect(getSafeRelativePath('  d:\\payload  ')).toEqual({ safe: false })
    // A drive-relative path can escape the worktree through that drive's current directory.
    expect(getSafeRelativePath('C:payload')).toEqual({ safe: false })
    expect(getSafeRelativePath('c:')).toEqual({ safe: false })
  })

  it('still rejects empty, whitespace-only, and parent-directory entries', () => {
    expect(getSafeRelativePath('')).toEqual({ safe: false })
    expect(getSafeRelativePath('   ')).toEqual({ safe: false })
    expect(getSafeRelativePath('../secrets')).toEqual({ safe: false })
    expect(getSafeRelativePath('safe/../../escape')).toEqual({ safe: false })
    expect(getSafeRelativePath('..\\escape')).toEqual({ safe: false })
    expect(getSafeRelativePath('foo\\..\\..\\escape')).toEqual({ safe: false })
    expect(getSafeRelativePath('.')).toEqual({ safe: false })
    expect(getSafeRelativePath('./')).toEqual({ safe: false })
  })

  it('rejects a drive designator hidden behind a dot segment', () => {
    expect(getSafeRelativePath('./C:payload')).toEqual({ safe: false })
    expect(getSafeRelativePath('.\\C:payload')).toEqual({ safe: false })
  })
})

describe('findExistingWorktreeSymlinkPaths', () => {
  let root: string
  let primary: string
  let worktree: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'orca-symlink-detection-'))
    primary = join(root, 'primary')
    worktree = join(root, 'worktree')
    mkdirSync(primary)
    mkdirSync(worktree)
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  // The fixture needs a literal C: directory, which Windows forbids; pure path cases run everywhere.
  const posixIt = process.platform === 'win32' ? it.skip : it

  posixIt('does not report a drive-qualified entry even when the literal path exists', async () => {
    mkdirSync(join(worktree, 'C:'))
    writeFileSync(join(primary, 'payload'), 'X=1\n')
    symlinkSync(join(primary, 'payload'), join(worktree, 'C:', 'payload'))
    symlinkSync(join(primary, 'payload'), join(worktree, 'C:payload'))

    await expect(
      findExistingWorktreeSymlinkPaths(worktree, ['C:/payload', 'C:\\payload', 'C:payload'])
    ).resolves.toEqual([])
  })

  it('ignores symlinks reached through a symlinked ancestor inside the worktree while keeping legitimate nested symlinks', async () => {
    const outside = join(root, 'outside')
    const outsideRealDir = join(outside, 'real-dir')
    mkdirSync(outsideRealDir, { recursive: true })
    symlinkSync(outsideRealDir, join(outside, 'target-link'), 'junction')
    symlinkSync(outside, join(worktree, 'cfg'), 'junction')

    mkdirSync(join(primary, 'node_modules'), { recursive: true })
    mkdirSync(join(worktree, 'apps', 'web'), { recursive: true })
    symlinkSync(
      join(primary, 'node_modules'),
      join(worktree, 'apps', 'web', 'node_modules'),
      'junction'
    )
    symlinkSync(join(worktree, 'apps', 'web'), join(worktree, 'alias-web'), 'junction')

    await expect(
      findExistingWorktreeSymlinkPaths(worktree, [
        'cfg/target-link',
        'alias-web/node_modules',
        'apps/web/node_modules'
      ])
    ).resolves.toEqual(['apps/web/node_modules'])
  })

  it('allows a symlinked prefix above worktreePath when intermediate ancestors below it are real directories', async () => {
    const realParent = join(root, 'real-parent')
    const realWorktree = join(realParent, 'wt')
    const aliasParent = join(root, 'alias-parent')
    mkdirSync(join(primary, 'node_modules'), { recursive: true })
    mkdirSync(join(realWorktree, 'apps', 'web'), { recursive: true })
    symlinkSync(
      join(primary, 'node_modules'),
      join(realWorktree, 'apps', 'web', 'node_modules'),
      'junction'
    )
    symlinkSync(realParent, aliasParent, 'junction')

    await expect(
      findExistingWorktreeSymlinkPaths(join(aliasParent, 'wt'), ['apps/web/node_modules'])
    ).resolves.toEqual(['apps/web/node_modules'])
  })
})
