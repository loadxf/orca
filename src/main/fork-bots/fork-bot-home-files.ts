// Orca's file commands (`files.*`) read and write a workspace by its folder, and a bot's home is a
// folder workspace, so they would hand an agent another bot's raw memory past the sharing rules (plan
// 9.3 part 1). An agent's call into a bot's home, or into a folder that holds one, is refused unless
// it proves it is that bot's own chat, or its agent while the bot shares its memory with its agents.
// Opening a file in the person's editor shows it to the person, not the agent, so those two commands
// are left alone.
import type { Bot } from '../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { isPathInsideOrEqual } from '../../shared/file-access/cross-platform-path'
import { botHomeFolder } from '../bots/bot-home'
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

async function assertForkFilesTarget(method: string, params: unknown, ctx: RpcContext) {
  const caller = forkCallerOf(ctx)
  const selector = worktreeOf(params)
  if (caller.kind === 'owner' || selector === null || SHOWN_TO_THE_PERSON.has(method)) {
    return
  }
  const homes = ctx.runtime.bots.list().filter((bot) => !opensHome(caller, bot))
  if (homes.length === 0) {
    return
  }
  const { worktree, executionHostId } = await ctx.runtime.resolveRuntimeFileTarget(selector)
  if (executionHostId !== LOCAL_EXECUTION_HOST_ID) {
    return
  }
  for (const bot of homes) {
    const home = botHomeFolder(bot)
    if (isPathInsideOrEqual(home, worktree.path) || isPathInsideOrEqual(worktree.path, home)) {
      throw new Error(
        `${FORK_BOT_HOME_FILES}: ${bot.name}'s folder is read only through Orca's bot commands (orca bot memory read, orca bot chats); its files are not opened for an agent.`
      )
    }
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
        await assertForkFilesTarget(erased.name, params, ctx)
        return erased.handler(params, ctx)
      }
  return Object.assign({}, method, { handler })
}

/** The file commands, each checking its workspace before it runs. */
export function withForkBotHomeFiles<T extends readonly RpcAnyMethodDeclaration[]>(
  methods: T
): T[number][] {
  return methods.map((method: T[number]) => guarded(method))
}
