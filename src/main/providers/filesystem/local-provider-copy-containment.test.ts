import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Repo } from '../../../shared/repository/repo-types'
import type { RuntimeStore } from '../../runtime/construction/runtime-store-contract'
import {
  PATH_ACCESS_DENIED_MESSAGE,
  resolveAuthorizedPath
} from '../../ipc/filesystem/access/filesystem-auth'
import { createLocalFilesystemProvider } from './local-provider'

const scratchDirs: string[] = []

async function makeProviderFixture() {
  const scratch = await mkdtemp(join(await realpath(tmpdir()), 'orca-local-provider-copy-'))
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
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: filesystem-auth reads only these four RuntimeStore accessors.
  const store = {
    getRepos: () => [repo],
    getProjectGroups: () => [],
    getFolderWorkspaces: () => [],
    getSettings: () => ({})
  } as unknown as RuntimeStore

  const provider = createLocalFilesystemProvider({
    requireStore: () => store,
    resolveAuthorizedPath
  })

  return { workspace, outside, provider }
}

async function createFileSymlinkOrSkipOnUnprivilegedWindows(
  target: string,
  linkPath: string
): Promise<boolean> {
  try {
    await symlink(target, linkPath, 'file')
    return true
  } catch (error) {
    if (process.platform === 'win32' && (error as NodeJS.ErrnoException)?.code === 'EPERM') {
      return false
    }
    throw error
  }
}

afterEach(async () => {
  await Promise.all(scratchDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('createLocalFilesystemProvider copy symlink containment', () => {
  it('rejects copying a symlink whose target resolves outside allowed roots', async () => {
    const { workspace, outside, provider } = await makeProviderFixture()
    const secretFile = join(outside, 'secret.txt')
    await writeFile(secretFile, 'outside-secret', 'utf8')
    const escapeLink = join(workspace, 'escape.txt')
    if (!(await createFileSymlinkOrSkipOnUnprivilegedWindows(secretFile, escapeLink))) {
      return
    }
    const destination = join(workspace, 'copied.txt')

    await expect(provider.copy(escapeLink, destination)).rejects.toThrow(PATH_ACCESS_DENIED_MESSAGE)
    expect(existsSync(destination)).toBe(false)
  })

  it('rejects copying to a dangling symlink destination inside a workspace', async () => {
    const { workspace, outside, provider } = await makeProviderFixture()
    const insideFile = join(workspace, 'inside.txt')
    await writeFile(insideFile, 'inside-data', 'utf8')
    const outsideTarget = join(outside, 'created-via-dangling.txt')
    const danglingDest = join(workspace, 'dangling-dest.txt')
    if (!(await createFileSymlinkOrSkipOnUnprivilegedWindows(outsideTarget, danglingDest))) {
      return
    }

    await expect(provider.copy(insideFile, danglingDest)).rejects.toThrow(
      PATH_ACCESS_DENIED_MESSAGE
    )
    expect(existsSync(outsideTarget)).toBe(false)
  })

  it('allows in-root symlink copy with COPYFILE_EXCL and keeps link-preserving rename/delete', async () => {
    const { workspace, outside, provider } = await makeProviderFixture()
    const insideFile = join(workspace, 'inside.txt')
    const secretFile = join(outside, 'secret.txt')
    await writeFile(insideFile, 'inside-ok', 'utf8')
    await writeFile(secretFile, 'keep-me', 'utf8')
    const inRootLink = join(workspace, 'in-root-link.txt')
    const escapeLink = join(workspace, 'escape.txt')
    if (
      !(await createFileSymlinkOrSkipOnUnprivilegedWindows(insideFile, inRootLink)) ||
      !(await createFileSymlinkOrSkipOnUnprivilegedWindows(secretFile, escapeLink))
    ) {
      return
    }

    const destination = join(workspace, 'nested', 'copied.txt')
    await provider.copy(inRootLink, destination)
    expect(await readFile(destination, 'utf8')).toBe('inside-ok')
    await expect(provider.copy(inRootLink, destination)).rejects.toMatchObject({ code: 'EEXIST' })

    const renamedLink = join(workspace, 'escape-renamed.txt')
    await provider.renameNoClobber(escapeLink, renamedLink)
    expect(existsSync(escapeLink)).toBe(false)
    expect(existsSync(renamedLink)).toBe(true)

    await provider.deletePath(renamedLink, false)
    expect(existsSync(renamedLink)).toBe(false)
    expect(await readFile(secretFile, 'utf8')).toBe('keep-me')
  })
})
