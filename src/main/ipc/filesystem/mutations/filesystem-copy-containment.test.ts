import type { IpcMainInvokeEvent } from 'electron'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { Store } from '../../../persistence/loading-store/store'
import type { IpcHandleListener } from '../../lazy-ipc-handle-group'
import { PATH_ACCESS_DENIED_MESSAGE } from '../access/filesystem-auth'
import { registerFilesystemMutationHandlers } from './filesystem-mutations'

vi.mock('electron', () => ({
  app: { getPath: () => tmpdir() },
  ipcMain: { handle: vi.fn() }
}))

const scratchDirs: string[] = []

async function makeWorkspaceFixture() {
  const scratch = await mkdtemp(join(await realpath(tmpdir()), 'orca-fs-copy-'))
  scratchDirs.push(scratch)
  const workspace = join(scratch, 'workspace')
  const outside = join(scratch, 'outside')
  await mkdir(workspace, { recursive: true })
  await mkdir(outside, { recursive: true })

  const repo: Repo = {
    id: 'repo-1',
    path: workspace,
    displayName: 'workspace',
    badgeColor: '#000000',
    addedAt: 1,
    kind: 'git'
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: filesystem-auth reads only these four Store accessors.
  const store = {
    getRepos: () => [repo],
    getProjectGroups: () => [],
    getFolderWorkspaces: () => [],
    getSettings: () => ({})
  } as unknown as Store

  const handlers = new Map<string, IpcHandleListener>()
  registerFilesystemMutationHandlers(store, {
    handle: (channel, listener) => {
      handlers.set(channel, listener)
    }
  })

  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fs:copy ignores the Electron IPC event argument.
  const fakeEvent = {} as IpcMainInvokeEvent
  const copy = (sourcePath: string, destinationPath: string) =>
    Promise.resolve(handlers.get('fs:copy')!(fakeEvent, { sourcePath, destinationPath }))

  return { workspace, outside, copy }
}

async function createFileSymlinkOrSkipOnUnprivilegedWindows(
  target: string,
  linkPath: string
): Promise<boolean> {
  try {
    await symlink(target, linkPath, 'file')
    return true
  } catch (error) {
    if (
      process.platform === 'win32' &&
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'EPERM'
    ) {
      return false
    }
    throw error
  }
}

afterEach(async () => {
  await Promise.all(scratchDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('fs:copy symlink containment', () => {
  it('rejects copying from a symlink whose target resolves outside allowed workspace roots', async () => {
    const { workspace, outside, copy } = await makeWorkspaceFixture()
    const secretFile = join(outside, 'secret.txt')
    await writeFile(secretFile, 'outside-secret', 'utf8')
    const escapeLink = join(workspace, 'escape.txt')
    if (!(await createFileSymlinkOrSkipOnUnprivilegedWindows(secretFile, escapeLink))) {
      return
    }
    const destination = join(workspace, 'copied.txt')

    await expect(copy(escapeLink, destination)).rejects.toThrow(PATH_ACCESS_DENIED_MESSAGE)
    expect(existsSync(destination)).toBe(false)
  })

  it('rejects copying to a dangling symlink destination inside a workspace', async () => {
    const { workspace, outside, copy } = await makeWorkspaceFixture()
    const insideFile = join(workspace, 'inside.txt')
    await writeFile(insideFile, 'inside-data', 'utf8')
    const outsideTarget = join(outside, 'created-via-dangling.txt')
    const danglingDest = join(workspace, 'dangling-dest.txt')
    if (!(await createFileSymlinkOrSkipOnUnprivilegedWindows(outsideTarget, danglingDest))) {
      return
    }

    await expect(copy(insideFile, danglingDest)).rejects.toThrow(PATH_ACCESS_DENIED_MESSAGE)
    expect(existsSync(outsideTarget)).toBe(false)
  })

  it('allows copying an in-root symlink to a new nested destination and preserves COPYFILE_EXCL', async () => {
    const { workspace, copy } = await makeWorkspaceFixture()
    const insideFile = join(workspace, 'inside.txt')
    await writeFile(insideFile, 'inside-ok', 'utf8')
    const inRootLink = join(workspace, 'in-root-link.txt')
    if (!(await createFileSymlinkOrSkipOnUnprivilegedWindows(insideFile, inRootLink))) {
      return
    }
    const destination = join(workspace, 'nested', 'copied.txt')

    await copy(inRootLink, destination)
    expect(await readFile(destination, 'utf8')).toBe('inside-ok')
    await expect(copy(inRootLink, destination)).rejects.toMatchObject({ code: 'EEXIST' })
  })
})
