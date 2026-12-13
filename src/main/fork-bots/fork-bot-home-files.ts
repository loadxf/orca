// Orca's file commands (`files.*`) read and write a workspace by its folder, and a bot's home is a
// folder workspace, so they would hand an agent another bot's raw memory past the sharing rules (plan
// 9.3 part 1). An agent's call into a bot's home, or into a folder that holds one, is refused unless
// it proves it is that bot's own chat, or its agent while the bot shares its memory with its agents.
// Opening a file in the person's editor shows it to the person, not the agent, so those two commands
// are left alone.
import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, resolve } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import {
  isPathInsideOrEqual,
  isWindowsAbsolutePathLike,
  resolveRuntimePath
} from '../../shared/file-access/cross-platform-path'
import { botHomeFolder } from '../bots/bot-home'
import { resolveTerminalStartupCwd } from '../../shared/shell/launch/terminal-startup-cwd'
import {
  eraseRpcMethods,
  isStreamingMethod,
  type RpcAnyMethodDeclaration,
  type RpcContext
} from '../runtime/rpc/core'
import { forkCallerOf, type ForkCaller } from './fork-caller'
import { readBotMemoryAgentsOn } from './fork-memory-sharing'
import { getActiveForkStore } from '../fork-store/fork-store'

export const FORK_BOT_HOME_FILES = 'fork_bot_home_files'

const SHOWN_TO_THE_PERSON: ReadonlySet<string> = new Set(['files.open', 'files.openDiff'])

function worktreeOf(params: unknown): string | null {
  return typeof params === 'object' &&
    params !== null &&
    'worktree' in params &&
    typeof params.worktree === 'string'
    ? params.worktree
    : null
}

/** A local path the command names outright: a terminal artifact's `absolutePath`, or an absolute
 *  `pathText` to resolve. Its worktree is only where the path was seen, not where it points. */
function namedLocalPath(params: unknown): string | null {
  if (typeof params !== 'object' || params === null) {
    return null
  }
  const absolute = Object.getOwnPropertyDescriptor(params, 'absolutePath')?.value
  const text = Object.getOwnPropertyDescriptor(params, 'pathText')?.value
  // Resolved, so a `..` can't step out of the path's own folder into a home.
  if (typeof absolute === 'string') {
    return resolve(absolute)
  }
  return typeof text === 'string' && isAbsolute(text) ? resolve(text) : null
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
  if (trimmed === '~') {
    return resolve(homeDir)
  }
  if (/^~[\\/]/.test(trimmed)) {
    return resolve(homeDir, trimmed.slice(2))
  }
  if (isAbsolute(trimmed)) {
    return resolve(trimmed)
  }
  if (isWindowsAbsolutePathLike(trimmed)) {
    return resolveRuntimePath('', trimmed, 'windows')
  }
  return resolve(homeDir, trimmed)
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
  return homeVariantsOf(home).some((root) => isPathInsideOrEqual(root, candidate))
}

function homeVariantsOf(home: string): string[] {
  if (!isAbsolute(home)) {
    return [home]
  }
  const resolvedHome = resolve(home)
  return resolvedHome === home ? [home] : [home, resolvedHome]
}

async function browseTargetInsideHomeResolved(rawPath: string, home: string): Promise<boolean> {
  const candidate = resolveServerBrowseTarget(rawPath)
  if (!candidate) {
    return false
  }
  const [realCandidate, realHome] = await Promise.all([
    realpath(candidate).catch(() => null),
    realpath(home).catch(() => null)
  ])
  const targets =
    realCandidate && realCandidate !== candidate ? [candidate, realCandidate] : [candidate]
  const roots = homeVariantsOf(home)
  if (realHome && !roots.includes(realHome)) {
    roots.push(realHome)
  }
  return roots.some((root) => targets.some((target) => isPathInsideOrEqual(root, target)))
}

/** The homes still closed to the caller on a local target, for a check of where the call landed. */
async function assertForkFilesTarget(
  method: string,
  params: unknown,
  ctx: RpcContext
): Promise<readonly Bot[] | null> {
  const caller = forkCallerOf(ctx)
  if (caller.kind === 'owner' || SHOWN_TO_THE_PERSON.has(method)) {
    return null
  }
  const homes = ctx.runtime.bots.list().filter((bot) => !opensHome(caller, bot))
  if (homes.length === 0) {
    return null
  }
  if (method === 'files.browseServerDir') {
    const path =
      typeof params === 'object' &&
      params !== null &&
      'path' in params &&
      typeof params.path === 'string'
        ? params.path
        : ''
    for (const entry of homes) {
      if (await browseTargetInsideHomeResolved(path, botHomeFolder(entry))) {
        refuseHome(entry)
      }
    }
    return homes
  }
  const selector = worktreeOf(params)
  if (selector === null) {
    return null
  }
  const { worktree, executionHostId } = await ctx.runtime.resolveRuntimeFileTarget(selector)
  if (executionHostId !== LOCAL_EXECUTION_HOST_ID) {
    return null
  }
  const named = namedLocalPath(params)
  refuseHome(
    closedHomeAt(homes, worktree.path) ??
      (named ? homes.find((entry) => isPathInsideOrEqual(botHomeFolder(entry), named)) : undefined)
  )
  return homes
}

// Resolves a path from text the caller wrote (relative to a cwd, `~/`, `file://`, a terminal's own
// cwd), so where it lands is known only once it has run.
const RESOLVES_A_PATH: ReadonlySet<string> = new Set(['files.resolveTerminalPath'])

function assertLandedOutside(homes: readonly Bot[], result: unknown): void {
  const landed =
    typeof result === 'object' && result !== null
      ? Object.getOwnPropertyDescriptor(result, 'absolutePath')?.value
      : undefined
  if (typeof landed === 'string') {
    refuseHome(homes.find((bot) => isPathInsideOrEqual(botHomeFolder(bot), landed)))
  }
}

/** The bot whose home is, holds, or is inside `path`, among homes the caller may not open. */
function closedHomeAt<B extends Bot>(homes: readonly B[], path: string): B | undefined {
  return homes.find((bot) => {
    const home = botHomeFolder(bot)
    return isPathInsideOrEqual(home, path) || isPathInsideOrEqual(path, home)
  })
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

function refuseStartIn(homes: readonly Bot[], start: string): void {
  const bot = homes.find((entry) => isPathInsideOrEqual(botHomeFolder(entry), start))
  if (bot) {
    throw new Error(
      `${FORK_BOT_HOME_LAUNCH}: ${bot.name}'s home is its own; only you or ${bot.name} start chats there. Ask ${bot.name} through a request instead.`
    )
  }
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
    refuseStartIn(homes, resolveTerminalStartupCwd(scope.path, cwd) ?? scope.path)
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
        const closed = await assertForkFilesTarget(erased.name, params, ctx)
        const result = await erased.handler(params, ctx)
        if (closed && RESOLVES_A_PATH.has(erased.name)) {
          assertLandedOutside(closed, result)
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
