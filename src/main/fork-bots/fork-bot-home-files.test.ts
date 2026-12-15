// Plan 9.3: a path an agent writes as text is judged by where it resolves, not by how it is spelled.
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { defineMethod, type RpcContext } from '../runtime/rpc/core'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { isWindowsAbsolutePathLike } from '../../shared/file-access/cross-platform-path'
import { setForkCaller } from './fork-caller'
import {
  assertForkBotHomeStart,
  browseTargetInsideHome,
  FORK_BOT_HOME_FILES,
  FORK_BOT_HOME_LAUNCH,
  withForkBotHomeFiles
} from './fork-bot-home-files'

vi.mock('../bots/bot-home', () => ({
  botHomeFolder: (bot: { folder: string }) =>
    isAbsolute(bot.folder) || isWindowsAbsolutePathLike(bot.folder)
      ? bot.folder
      : `/bots/${bot.folder}`
}))

it('protects a bot’s own SOUL from generic writes while keeping ordinary files and the real owner editor available', async () => {
  const [write] = withForkBotHomeFiles([
    defineMethod({
      name: 'files.write',
      permission: 'workspace',
      params: z.object({ worktree: z.string(), relativePath: z.string() }),
      handler: async () => 'written'
    })
  ])
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard reads only the bot catalog, caller and resolved file target.
  const ctx = {
    caller: LOCAL_CLI_RPC_CALLER,
    runtime: {
      bots: { list: () => [{ id: 'builder', folder: 'builder' }] },
      resolveRuntimeFileTarget: async () => ({
        worktree: { path: '/bots/builder' },
        executionHostId: 'local'
      })
    }
  } as unknown as RpcContext
  setForkCaller(ctx, { kind: 'bot', botId: 'builder', sessionId: 'own-chat', agent: false })
  await expect(
    write.handler({ worktree: 'fixture', relativePath: 'SOUL.md' }, ctx)
  ).rejects.toThrow(/exact draft/)
  await expect(write.handler({ worktree: 'fixture', relativePath: 'draft.md' }, ctx)).resolves.toBe(
    'written'
  )
  const owner: RpcContext = { ...ctx, caller: DESKTOP_RPC_CALLER, localOwnerWindow: true }
  setForkCaller(owner, { kind: 'owner' })
  await expect(
    write.handler({ worktree: 'fixture', relativePath: 'SOUL.md' }, owner)
  ).resolves.toBe('written')
})

describe('a terminal path that resolves into another bot’s home', () => {
  it('is refused however it was written', async () => {
    const [method] = withForkBotHomeFiles([
      defineMethod({
        name: 'files.resolveTerminalPath',
        permission: 'workspace',
        params: z.object({ worktree: z.string(), pathText: z.string() }),
        handler: async (params: { pathText: string }) => ({
          absolutePath:
            params.pathText === '../builder/MEMORY.md' ? '/bots/builder/MEMORY.md' : '/work/a.ts'
        })
      })
    ])
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard reads only bots and the file target.
    const ctx = {
      caller: LOCAL_CLI_RPC_CALLER,
      runtime: {
        bots: { list: () => [{ id: 'builder', name: 'Builder', folder: 'builder' }] },
        resolveRuntimeFileTarget: async () => ({
          worktree: { path: '/work' },
          executionHostId: 'local'
        })
      }
    } as unknown as RpcContext
    const resolve = (pathText: string) => method.handler({ worktree: 'id:work', pathText }, ctx)
    await expect(resolve('../builder/MEMORY.md')).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(resolve('a.ts')).resolves.toEqual({ absolutePath: '/work/a.ts' })
  })
})

describe('a start in another bot’s home', () => {
  it('is refused only where the workspace resolves into it, never for a lookup it can’t make', async () => {
    const paths: Record<string, string> = { 'id:home': '/bots/builder/notes', 'id:work': '/work' }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard reads only bots and the launch scope.
    const ctx = {
      caller: LOCAL_CLI_RPC_CALLER,
      runtime: {
        bots: { list: () => [{ id: 'builder', name: 'Builder', folder: 'builder' }] },
        resolveTerminalWorkspaceLaunchScope: async (selector: string) => {
          const path = paths[selector]
          if (!path) {
            throw new Error('selector_not_found')
          }
          return { path, connectionId: null }
        }
      }
    } as unknown as RpcContext
    await expect(assertForkBotHomeStart(ctx, 'id:home')).rejects.toThrow(FORK_BOT_HOME_LAUNCH)
    await expect(assertForkBotHomeStart(ctx, 'id:work', '../bots/builder')).rejects.toThrow(
      FORK_BOT_HOME_LAUNCH
    )
    await expect(assertForkBotHomeStart(ctx, 'id:work')).resolves.toBeUndefined()
    await expect(assertForkBotHomeStart(ctx, 'id:missing')).resolves.toBeUndefined()
  })
})

describe('files.browseServerDir against bot homes', () => {
  it('refuses non-owner bots from browsing another bot home while keeping owner, own bot, and non-bot folders open', async () => {
    const [browse] = withForkBotHomeFiles([
      defineMethod({
        name: 'files.browseServerDir',
        permission: 'workspace',
        params: z.object({ path: z.string(), markGitRepos: z.boolean().optional() }),
        handler: async (params: { path: string }) => ({
          resolvedPath: params.path,
          entries: [{ name: 'MEMORY.md', isDirectory: false, isSymlink: false }],
          pathFlavor: 'posix' as const
        })
      })
    ])
    const makeCtx = (caller: 'owner' | 'unknown' | 'self') => {
      const value = {
        caller: caller === 'owner' ? DESKTOP_RPC_CALLER : LOCAL_CLI_RPC_CALLER,
        runtime: {
          bots: { list: () => [{ id: 'builder', name: 'Builder', folder: 'builder' }] }
        }
      }
      if (caller === 'self') {
        setForkCaller(value, { kind: 'bot', botId: 'builder', sessionId: 'c1', agent: false })
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: browseServerDir guard reads only caller and bots.
      return value as unknown as RpcContext
    }

    await expect(browse.handler({ path: '/bots/builder' }, makeCtx('unknown'))).rejects.toThrow(
      FORK_BOT_HOME_FILES
    )
    await expect(
      browse.handler({ path: '/bots/builder/memory' }, makeCtx('unknown'))
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(
      browse.handler({ path: '/bots/other/../builder/memory' }, makeCtx('unknown'))
    ).rejects.toThrow(FORK_BOT_HOME_FILES)

    await expect(
      browse.handler({ path: '/work/project' }, makeCtx('unknown'))
    ).resolves.toMatchObject({
      resolvedPath: '/work/project'
    })
    await expect(browse.handler({ path: '~' }, makeCtx('unknown'))).resolves.toMatchObject({
      resolvedPath: '~'
    })
    await expect(
      browse.handler({ path: '/bots/builder' }, makeCtx('owner'))
    ).resolves.toMatchObject({
      resolvedPath: '/bots/builder'
    })
    await expect(browse.handler({ path: '/' }, makeCtx('owner'))).resolves.toMatchObject({
      resolvedPath: '/'
    })
    await expect(browse.handler({ path: '/bots/builder' }, makeCtx('self'))).resolves.toMatchObject(
      {
        resolvedPath: '/bots/builder'
      }
    )

    // Tilde, home-relative, and Windows drive-list resolution invariants.
    expect(
      browseTargetInsideHome(
        '~/.orca/bots/builder/memory',
        '/home/u/.orca/bots/builder',
        '/home/u',
        'linux'
      )
    ).toBe(true)
    expect(
      browseTargetInsideHome('.orca/bots/builder', '/home/u/.orca/bots/builder', '/home/u', 'linux')
    ).toBe(true)
    expect(
      browseTargetInsideHome('/', 'C:\\Users\\u\\.orca\\bots\\builder', 'C:\\Users\\u', 'win32')
    ).toBe(false)
  })
})

describe('chat images, symlinked homes, and workspace symlinks into closed bot homes', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true })
    }
  })

  async function makeFixture() {
    const root = await mkdtemp(join(tmpdir(), 'orca-fork-bot-home-files-'))
    tempDirs.push(root)
    const realBots = join(root, 'real-bots')
    const realAssistant = join(realBots, 'assistant')
    const symBots = join(root, 'sym-bots')
    const workDir = join(root, 'work')
    await mkdir(realAssistant, { recursive: true })
    await mkdir(workDir, { recursive: true })
    await writeFile(join(realAssistant, 'MEMORY.md'), 'top secret memory\n')
    await writeFile(join(realAssistant, 'secret.png'), 'PNGDATA')
    await writeFile(join(workDir, 'ok.txt'), 'ok\n')
    const dirLinkType = process.platform === 'win32' ? 'junction' : 'dir'
    await symlink(realBots, symBots, dirLinkType)
    await symlink(realAssistant, join(workDir, 'leak'), dirLinkType)
    return {
      realAssistant,
      symAssistant: join(symBots, 'assistant'),
      workDir
    }
  }

  function makeLocalCtx(
    botFolder: string,
    worktreePath: string,
    caller: 'owner' | 'other' | 'self' = 'other'
  ): RpcContext {
    const value = {
      caller: caller === 'owner' ? DESKTOP_RPC_CALLER : LOCAL_CLI_RPC_CALLER,
      runtime: {
        bots: {
          list: () => [{ id: 'assistant', name: 'Assistant', folder: botFolder }]
        },
        resolveRuntimeFileTarget: async () => ({
          worktree: { path: worktreePath },
          executionHostId: 'local'
        })
      }
    }
    if (caller === 'self') {
      setForkCaller(value, { kind: 'bot', botId: 'assistant', sessionId: 'a1', agent: false })
    } else if (caller === 'other') {
      setForkCaller(value, { kind: 'bot', botId: 'builder', sessionId: 'b1', agent: false })
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the file guard reads only caller, bots, and resolveRuntimeFileTarget.
    return value as unknown as RpcContext
  }

  it('refuses files.readChatImage aimed at a closed bot home via another worktree or symlink', async () => {
    const { realAssistant, symAssistant, workDir } = await makeFixture()
    const [readChatImage] = withForkBotHomeFiles([
      defineMethod({
        name: 'files.readChatImage',
        permission: 'workspace',
        params: z.object({ worktree: z.string(), path: z.string() }),
        handler: async (params: { path: string }) => ({ content: params.path })
      })
    ])
    const otherCtx = makeLocalCtx(symAssistant, workDir, 'other')
    const ownerCtx = makeLocalCtx(symAssistant, workDir, 'owner')
    const selfCtx = makeLocalCtx(symAssistant, workDir, 'self')

    await expect(
      readChatImage.handler(
        { worktree: 'id:work', path: join(symAssistant, 'secret.png') },
        otherCtx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(
      readChatImage.handler(
        { worktree: 'id:work', path: join(realAssistant, 'secret.png') },
        otherCtx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(
      readChatImage.handler(
        { worktree: 'id:work', path: join(workDir, 'leak', 'secret.png') },
        otherCtx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)

    // Windows extended-length prefix (\\?\) cannot bypass home containment on any host.
    const winCtx = makeLocalCtx('C:\\Users\\u\\.orca\\bots\\assistant', 'C:\\work', 'other')
    await expect(
      readChatImage.handler(
        { worktree: 'id:work', path: '\\\\?\\C:\\Users\\u\\.orca\\bots\\assistant\\secret.png' },
        winCtx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)

    // Owner, the bot itself, and non-bot images remain allowed.
    await expect(
      readChatImage.handler(
        { worktree: 'id:work', path: join(realAssistant, 'secret.png') },
        ownerCtx
      )
    ).resolves.toEqual({ content: join(realAssistant, 'secret.png') })
    await expect(
      readChatImage.handler(
        { worktree: 'id:work', path: join(realAssistant, 'secret.png') },
        selfCtx
      )
    ).resolves.toEqual({ content: join(realAssistant, 'secret.png') })
    await expect(
      readChatImage.handler({ worktree: 'id:work', path: join(workDir, 'ok.txt') }, otherCtx)
    ).resolves.toEqual({ content: join(workDir, 'ok.txt') })
  })

  it('refuses symlinked-ancestor canonical paths and workspace symlinks on resolveTerminalPath, stat, pathsExist, and terminal artifacts', async () => {
    const { realAssistant, symAssistant, workDir } = await makeFixture()
    let resolveInvocations = 0
    const [resolveTerminalPath] = withForkBotHomeFiles([
      defineMethod({
        name: 'files.resolveTerminalPath',
        permission: 'workspace',
        params: z.object({ worktree: z.string(), pathText: z.string() }),
        handler: async (params: { pathText: string }) => {
          resolveInvocations++
          return {
            absolutePath:
              params.pathText === 'indirect'
                ? join(realAssistant, 'MEMORY.md')
                : resolve(workDir, params.pathText),
            openTarget: { grantId: 'minted-grant' }
          }
        }
      })
    ])
    const [readTerminalArtifact] = withForkBotHomeFiles([
      defineMethod({
        name: 'files.readTerminalArtifact',
        permission: 'workspace',
        params: z.object({ worktree: z.string(), grantId: z.string(), absolutePath: z.string() }),
        handler: async () => ({ content: 'top secret memory' })
      })
    ])
    const [statMethod] = withForkBotHomeFiles([
      defineMethod({
        name: 'files.stat',
        permission: 'workspace',
        params: z.object({ worktree: z.string(), relativePath: z.string() }),
        handler: async () => ({ size: 18, isDirectory: false, mtime: 1 })
      })
    ])
    const [pathsExistMethod] = withForkBotHomeFiles([
      defineMethod({
        name: 'files.pathsExist',
        permission: 'workspace',
        params: z.object({ worktree: z.string(), relativePaths: z.array(z.string()) }),
        handler: async (params: { relativePaths: string[] }) =>
          params.relativePaths.map((p) => ({ exists: p.endsWith('MEMORY.md') }))
      })
    ])

    const ctx = makeLocalCtx(symAssistant, workDir, 'other')

    // Canonical realpath when botHomeFolder uses a symlinked ancestor (/var -> /private/var).
    await expect(
      resolveTerminalPath.handler(
        { worktree: 'id:work', pathText: join(realAssistant, 'MEMORY.md') },
        ctx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    expect(resolveInvocations).toBe(0)

    // Post-resolution check also canonicalizes botHomeFolder when handler returns realpath.
    await expect(
      resolveTerminalPath.handler({ worktree: 'id:work', pathText: 'indirect' }, ctx)
    ).rejects.toThrow(FORK_BOT_HOME_FILES)

    // Terminal artifact read with canonical path when bot home uses symlinked ancestor.
    await expect(
      readTerminalArtifact.handler(
        { worktree: 'id:work', grantId: 'g1', absolutePath: join(realAssistant, 'MEMORY.md') },
        ctx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)

    // Workspace symlink pointing into closed bot home on stat, pathsExist, and resolveTerminalPath.
    await expect(
      statMethod.handler({ worktree: 'id:work', relativePath: 'leak/MEMORY.md' }, ctx)
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(
      statMethod.handler({ worktree: 'id:work', relativePath: 'leak/missing.md' }, ctx)
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(
      pathsExistMethod.handler(
        { worktree: 'id:work', relativePaths: ['ok.txt', 'leak/MEMORY.md'] },
        ctx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(
      pathsExistMethod.handler(
        { worktree: 'id:work', relativePaths: ['ok.txt', 'leak/missing.md'] },
        ctx
      )
    ).rejects.toThrow(FORK_BOT_HOME_FILES)
    await expect(
      resolveTerminalPath.handler({ worktree: 'id:work', pathText: 'leak/MEMORY.md' }, ctx)
    ).rejects.toThrow(FORK_BOT_HOME_FILES)

    // Ordinary files in the caller's own worktree remain allowed.
    await expect(
      statMethod.handler({ worktree: 'id:work', relativePath: 'ok.txt' }, ctx)
    ).resolves.toMatchObject({ size: 18 })
    await expect(
      pathsExistMethod.handler({ worktree: 'id:work', relativePaths: ['ok.txt'] }, ctx)
    ).resolves.toEqual([{ exists: false }])
    await expect(
      resolveTerminalPath.handler({ worktree: 'id:work', pathText: 'ok.txt' }, ctx)
    ).resolves.toMatchObject({ absolutePath: join(workDir, 'ok.txt') })
  })
})
