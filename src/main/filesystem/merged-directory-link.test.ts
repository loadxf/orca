import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import type * as FsPromises from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DirectoryLinkError,
  MERGE_PENDING_SUFFIX,
  mergeDirectoryIntoLink
} from './merged-directory-link'

const fsPromisesMock = vi.hoisted(() => ({
  lstat: vi.fn()
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>()
  fsPromisesMock.lstat.mockImplementation(actual.lstat)
  return {
    ...actual,
    lstat: fsPromisesMock.lstat
  }
})

const roots: string[] = []

function makeDirs() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orca-merged-dir-link-')))
  roots.push(root)
  const source = join(root, 'source')
  const destination = join(root, 'destination')
  mkdirSync(source, { recursive: true })
  mkdirSync(destination, { recursive: true })
  return { root, source, destination }
}

afterEach(async () => {
  const actual = await vi.importActual<typeof FsPromises>('node:fs/promises')
  fsPromisesMock.lstat.mockImplementation(actual.lstat)
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('mergeDirectoryIntoLink hard-link deduplication identity', () => {
  it('retains distinct colliding files instead of unlinking them when the filesystem reports ino === 0n', async () => {
    const { source, destination } = makeDirs()
    writeFileSync(join(source, 'session.jsonl'), 'private-data\n', 'utf8')
    writeFileSync(join(destination, 'session.jsonl'), 'shared-data\n', 'utf8')
    writeFileSync(join(source, 'unique.jsonl'), 'unique-data\n', 'utf8')

    const actual = await vi.importActual<typeof FsPromises>('node:fs/promises')
    fsPromisesMock.lstat.mockImplementation(
      async (
        path: Parameters<typeof actual.lstat>[0],
        options?: Parameters<typeof actual.lstat>[1]
      ) => {
        const stats = await actual.lstat(path, options)
        if (basename(String(path)) === 'session.jsonl' && stats.isFile()) {
          return Object.assign(Object.create(Object.getPrototypeOf(stats)), stats, {
            dev: 1n,
            ino: 0n
          })
        }
        return stats
      }
    )

    const warnings: unknown[] = []
    const outcome = await mergeDirectoryIntoLink({
      source,
      destination,
      platform: process.platform,
      onWarning: (error) => warnings.push(error)
    })

    expect(outcome).toBe('linked')
    expect(readFileSync(join(destination, 'session.jsonl'), 'utf8')).toBe('shared-data\n')
    expect(readFileSync(join(destination, 'unique.jsonl'), 'utf8')).toBe('unique-data\n')
    expect(readFileSync(join(`${source}${MERGE_PENDING_SUFFIX}`, 'session.jsonl'), 'utf8')).toBe(
      'private-data\n'
    )
    expect(warnings).toEqual([
      expect.objectContaining({
        code: 'retained-conflict'
      })
    ])
    expect(warnings[0]).toBeInstanceOf(DirectoryLinkError)
  })

  it('retains a colliding file when destination entry is not a regular file even with matching dev/ino', async () => {
    const { source, destination } = makeDirs()
    writeFileSync(join(source, 'entry'), 'private-file\n', 'utf8')
    mkdirSync(join(destination, 'entry'), { recursive: true })
    writeFileSync(join(destination, 'entry', 'inside.txt'), 'keep\n', 'utf8')

    const actual = await vi.importActual<typeof FsPromises>('node:fs/promises')
    fsPromisesMock.lstat.mockImplementation(
      async (
        path: Parameters<typeof actual.lstat>[0],
        options?: Parameters<typeof actual.lstat>[1]
      ) => {
        const stats = await actual.lstat(path, options)
        if (basename(String(path)) === 'entry') {
          return Object.assign(Object.create(Object.getPrototypeOf(stats)), stats, {
            dev: 1n,
            ino: 42n
          })
        }
        return stats
      }
    )

    const warnings: unknown[] = []
    await mergeDirectoryIntoLink({
      source,
      destination,
      platform: process.platform,
      onWarning: (error) => warnings.push(error)
    })

    expect(readFileSync(join(`${source}${MERGE_PENDING_SUFFIX}`, 'entry'), 'utf8')).toBe(
      'private-file\n'
    )
    expect(readFileSync(join(destination, 'entry', 'inside.txt'), 'utf8')).toBe('keep\n')
    expect(warnings).toEqual([expect.objectContaining({ code: 'retained-conflict' })])
  })

  it('still deduplicates genuine hard-linked files with a nonzero inode and invokes beforeShare', async () => {
    const { source, destination } = makeDirs()
    writeFileSync(join(destination, 'shared.jsonl'), 'same-inode\n', 'utf8')
    linkSync(join(destination, 'shared.jsonl'), join(source, 'shared.jsonl'))

    const warnings: unknown[] = []
    const sharedBefore: string[] = []
    const outcome = await mergeDirectoryIntoLink({
      source,
      destination,
      platform: process.platform,
      onWarning: (error) => warnings.push(error),
      beforeShare: (path) => {
        sharedBefore.push(path)
      }
    })

    expect(outcome).toBe('linked')
    expect(readFileSync(join(destination, 'shared.jsonl'), 'utf8')).toBe('same-inode\n')
    expect(existsSync(`${source}${MERGE_PENDING_SUFFIX}`)).toBe(false)
    expect(sharedBefore).toEqual([join(`${source}${MERGE_PENDING_SUFFIX}`, 'shared.jsonl')])
    expect(warnings).toEqual([])
  })
})
