// Orca's file commands (`files.*`) read and write a workspace by its folder, and a bot's home is a
// folder workspace, so they would hand an agent another bot's raw memory past the sharing rules (plan
// 9.3 part 1). An agent's call into a bot's home, or into a folder that holds one, is refused unless
// it proves it is that bot's own chat, or its agent while the bot shares its memory with its agents.
// Opening a file in the person's editor shows it to the person, not the agent, so those two commands
// are left alone.
import type { Bot } from '../../shared/bot-types'
import { basename, dirname, join } from 'node:path'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { resolveTerminalStartupCwd } from '../../shared/shell/launch/terminal-startup-cwd'
import { botHomeFolder } from '../bots/bot-home'
import { getActiveForkStore } from '../fork-store/fork-store'
import {
  eraseRpcMethods,
  isStreamingMethod,
  type RpcAnyMethodDeclaration,
  type RpcContext
} from '../runtime/rpc/core'
import {
  browseTargetInsideHome,
  browseTargetInsideHomeResolved,
  extractFileTargetPaths,
  lexicalPathVariants,
  pathVariantsAsync,
  resolveServerBrowseTarget,
  variantsInsideHome,
  variantsOverlapHome
} from './bot-home-path-containment'
import { forkCallerOf, type ForkCaller } from './fork-caller'
import { readBotMemoryAgentsOn } from './fork-memory-sharing'
import { isLocalOwnerWindow } from '../fork-assistant/willy-owner-identity'
import { assertWillyFileTarget } from './willy-file-target'
import { FILE_REPLACE_WITH_UPLOAD_METHOD } from '../../shared/file-write/file-bytes-write'

export { browseTargetInsideHome, resolveServerBrowseTarget }

export const FORK_BOT_HOME_FILES = 'fork_bot_home_files'

const SHOWN_TO_THE_PERSON: ReadonlySet<string> = new Set(['files.open', 'files.openDiff'])
const SOUL_MUTATIONS = new Set([
  'files.write',
  'files.writeIfUnchanged',
  'files.writeBase64',
  'files.writeBase64Chunk',
  'files.createFile',
  'files.createDir',
  'files.createDirNoClobber',
  'files.commitUpload',
  FILE_REPLACE_WITH_UPLOAD_METHOD,
  'files.rename',
  'files.copy',
  'files.delete',
  'files.writeTerminalArtifact'
])

async function assertNoAgentSoulWrite(
  method: string,
  params: unknown,
  ctx: RpcContext
): Promise<void> {
  if (
    !SOUL_MUTATIONS.has(method) ||
    (isLocalOwnerWindow(ctx) && forkCallerOf(ctx).kind === 'owner')
  ) {
    return
  }
  const bots = ctx.runtime.bots.list()
  if (bots.length === 0) {
    return
  }
  const selector = worktreeOf(params)
  if (selector === null) {
    return
  }
  const { worktree, executionHostId } = await ctx.runtime.resolveRuntimeFileTarget(selector)
  await assertWillyFileTarget(method, params, ctx, executionHostId, worktree.path)
  if (executionHostId !== LOCAL_EXECUTION_HOST_ID) {
    return
  }
  const affected =
    method === 'files.copy'
      ? { destinationRelativePath: fieldOf(params, 'destinationRelativePath') }
      : params
  const targets = await Promise.all(
    extractFileTargetPaths(method, affected, worktree.path).map((target) => {
      const leaf =
        process.platform === 'win32'
          ? basename(target)
              .replace(/:.*$/, '')
              .replace(/[. ]+$/, '')
          : ''
      return pathVariantsAsync(leaf ? join(dirname(target), leaf) : target)
    })
  )
  for (const bot of bots) {
    const soul = await pathVariantsAsync(join(botHomeFolder(bot), 'SOUL.md'))
    if (targets.some((target) => variantsOverlapHome(soul, target))) {
      throw new Error('SOUL.md requires approval of the exact draft in the main Orca window.')
    }
  }
}

type ClosedHome = { bot: Bot; roots: readonly string[] }

function fieldOf(params: unknown, key: string): unknown {
  return typeof params === 'object' && params !== null
    ? Object.getOwnPropertyDescriptor(params, key)?.value
    : undefined
}

function worktreeOf(params: unknown): string | null {
  const worktree = fieldOf(params, 'worktree')
  return typeof worktree === 'string' ? worktree : null
}

function opensHome(caller: ForkCaller, bot: Pick<Bot, 'id'>): boolean {
  if (caller.kind === 'owner') {
    return true
  }
  return (
    caller.kind === 'bot' &&
    caller.botId === bot.id &&
    (!caller.agent || readBotMemoryAgentsOn(getActiveForkStore(), bot.id))
  )
}

function refuseHome(bot: Pick<Bot, 'name'> | undefined): void {
  if (bot) {
    throw new Error(
      `${FORK_BOT_HOME_FILES}: ${bot.name}'s folder is read only through Orca's bot commands (orca bot memory read, orca bot chats); its files are not opened for an agent.`
    )
  }
}

async function resolveClosedHomes(homes: readonly Bot[]): Promise<ClosedHome[]> {
  return Promise.all(
    homes.map(async (bot) => ({ bot, roots: await pathVariantsAsync(botHomeFolder(bot)) }))
  )
}

/** The homes still closed to the caller on a local target, for a check of where the call landed. */
async function assertForkFilesTarget(
  method: string,
  params: unknown,
  ctx: RpcContext
): Promise<readonly ClosedHome[] | null> {
  const caller = forkCallerOf(ctx)
  if (caller.kind === 'owner' || SHOWN_TO_THE_PERSON.has(method)) {
    return null
  }
  const rawHomes = ctx.runtime.bots.list().filter((bot) => !opensHome(caller, bot))
  if (rawHomes.length === 0) {
    return null
  }
  if (method === 'files.browseServerDir') {
    const path = fieldOf(params, 'path')
    const rawPath = typeof path === 'string' ? path : ''
    const closed = await resolveClosedHomes(rawHomes)
    for (const entry of closed) {
      if (await browseTargetInsideHomeResolved(rawPath, entry.roots)) {
        refuseHome(entry.bot)
      }
    }
    return closed
  }
  const selector = worktreeOf(params)
  if (selector === null) {
    return null
  }
  const { worktree, executionHostId } = await ctx.runtime.resolveRuntimeFileTarget(selector)
  if (executionHostId !== LOCAL_EXECUTION_HOST_ID) {
    return null
  }
  const closed = await resolveClosedHomes(rawHomes)
  const worktreeVariants = await pathVariantsAsync(worktree.path)
  refuseHome(closed.find((entry) => variantsOverlapHome(entry.roots, worktreeVariants))?.bot)

  if (method === 'files.resolveTerminalPath') {
    const terminal = fieldOf(params, 'terminal')
    const terminalWorktree =
      typeof terminal === 'string' && terminal.length > 0
        ? ctx.runtime.terminalWorktreeId?.(terminal)
        : null
    if (typeof terminalWorktree === 'string' && terminalWorktree.length > 0) {
      refuseHome(
        closed.find(
          (entry) =>
            entry.bot.folderWorkspaceId.length > 0 &&
            terminalWorktree.includes(entry.bot.folderWorkspaceId)
        )?.bot
      )
    }
  }

  for (const target of extractFileTargetPaths(method, params, worktree.path)) {
    const variants = await pathVariantsAsync(target)
    refuseHome(closed.find((entry) => variantsInsideHome(entry.roots, variants))?.bot)
  }
  return closed
}

// Resolves a path from text the caller wrote (relative to a cwd, `~/`, `file://`, a terminal's own
// cwd), so where it lands is known only once it has run.
const RESOLVES_A_PATH: ReadonlySet<string> = new Set(['files.resolveTerminalPath'])

async function assertLandedOutside(homes: readonly ClosedHome[], result: unknown): Promise<void> {
  if (typeof result !== 'object' || result === null) {
    return
  }
  const candidates: string[] = []
  const landed = fieldOf(result, 'absolutePath')
  if (typeof landed === 'string' && landed.length > 0) {
    candidates.push(landed)
  }
  const openTarget = fieldOf(result, 'openTarget')
  const targetPath = fieldOf(openTarget, 'absolutePath')
  if (typeof targetPath === 'string' && targetPath.length > 0 && targetPath !== landed) {
    candidates.push(targetPath)
  }
  for (const candidate of candidates) {
    const variants = await pathVariantsAsync(candidate)
    refuseHome(homes.find((entry) => variantsInsideHome(entry.roots, variants))?.bot)
  }
}

export const FORK_BOT_HOME_LAUNCH = 'fork_bot_home_launch'

type StartContext = Pick<RpcContext, 'caller' | 'runtime'>

/** A chat, agent or terminal started in a bot's home, or a folder inside it, gets that bot's
 *  preamble, memory and fence, so only the owner, Orca, that bot's own chat, or its agents while it
 *  shares its memory with them may. A folder that only holds a home (the home folder the floating
 *  workspace opens in) is not one. `cwd` is resolved against the workspace as a terminal's is. */
export function assertForkBotHomeLaunch(
  ctx: StartContext,
  target: { kind: string; workspacePath?: string; connectionId?: string | null },
  cwd?: string,
  caller: ForkCaller = forkCallerOf(ctx)
): void {
  if (caller.kind === 'owner' || target.kind !== 'existing' || !target.workspacePath) {
    return
  }
  if (target.connectionId) {
    return
  }
  const start = resolveTerminalStartupCwd(target.workspacePath, cwd) ?? target.workspacePath
  refuseStartIn(closedHomes(ctx, caller), start)
}

function closedHomes(ctx: StartContext, caller: ForkCaller): readonly Bot[] {
  return caller.kind === 'owner'
    ? []
    : ctx.runtime.bots.list().filter((entry) => !opensHome(caller, entry))
}

function throwStartRefusal(bot: Pick<Bot, 'name'> | undefined): void {
  if (bot) {
    throw new Error(
      `${FORK_BOT_HOME_LAUNCH}: ${bot.name}'s home is its own; only you or ${bot.name} start chats there. Ask ${bot.name} through a request instead.`
    )
  }
}

function refuseStartIn(homes: readonly Bot[], start: string): void {
  const startVariants = lexicalPathVariants(start)
  throwStartRefusal(
    homes.find((entry) =>
      variantsInsideHome(lexicalPathVariants(botHomeFolder(entry)), startVariants)
    )
  )
}

async function refuseStartInAsync(homes: readonly Bot[], start: string): Promise<void> {
  const closed = await resolveClosedHomes(homes)
  const startVariants = await pathVariantsAsync(start)
  throwStartRefusal(closed.find((entry) => variantsInsideHome(entry.roots, startVariants))?.bot)
}

/** The same rule for a workspace the start already resolved (a worker's): its path, never looked up
 *  again. Orca's own starts pass no caller. */
export function assertForkBotHomeStartAt(
  ctx: StartContext,
  workspacePath: string,
  caller: ForkCaller = forkCallerOf(ctx)
): void {
  refuseStartIn(closedHomes(ctx, caller), workspacePath)
}

/** The same rule for a start that names its workspace by selector. Only a path that resolves inside
 *  another bot's home is refused: a selector this lookup can't resolve is left to the start, which
 *  gives its own answer. */
export async function assertForkBotHomeStart(
  ctx: StartContext,
  worktree: string,
  cwd?: string,
  caller: ForkCaller = forkCallerOf(ctx)
): Promise<void> {
  const homes = closedHomes(ctx, caller)
  if (homes.length === 0) {
    return
  }
  const scope = await ctx.runtime
    .resolveTerminalWorkspaceLaunchScope(worktree, undefined, { readOnly: true })
    .catch(() => null)
  if (scope && !scope.connectionId) {
    await refuseStartInAsync(homes, resolveTerminalStartupCwd(scope.path, cwd) ?? scope.path)
  }
}

function guarded<M extends RpcAnyMethodDeclaration>(method: M): M {
  const [erased] = eraseRpcMethods([method])
  const handler = isStreamingMethod(erased)
    ? async (params: unknown, ctx: RpcContext, emit: (result: unknown) => void) => {
        await assertForkFilesTarget(erased.name, params, ctx)
        return erased.handler(params, ctx, emit)
      }
    : async (params: unknown, ctx: RpcContext) => {
        await assertNoAgentSoulWrite(erased.name, params, ctx)
        const closed = await assertForkFilesTarget(erased.name, params, ctx)
        const result = await erased.handler(params, ctx)
        if (closed && RESOLVES_A_PATH.has(erased.name)) {
          await assertLandedOutside(closed, result)
        }
        return result
      }
  return Object.assign({}, method, { handler })
}

/** The file commands, each checking its workspace before it runs. */
export function withForkBotHomeFiles<T extends readonly RpcAnyMethodDeclaration[]>(
  methods: T
): T[number][] {
  return methods.map((method: T[number]) => guarded(method))
}
