// Plan 9.3: a path an agent writes as text is judged by where it resolves, not by how it is spelled.
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { defineMethod, type RpcContext } from '../runtime/rpc/core'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { setForkCaller } from './fork-caller'
import {
  assertForkBotHomeStart,
  browseTargetInsideHome,
  FORK_BOT_HOME_FILES,
  FORK_BOT_HOME_LAUNCH,
  withForkBotHomeFiles
} from './fork-bot-home-files'

vi.mock('../bots/bot-home', () => ({
  botHomeFolder: (bot: { folder: string }) => `/bots/${bot.folder}`
}))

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
