// Who a call is from, as the fork's gated commands judge it: the person (app or phone), or a bot's
// chat or agent proven by its caller token. An agent with no valid token is refused on those commands.
import {
  isAgentRpcCaller,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import {
  FORK_CALLER_TOKEN_PARAM,
  FORK_GATED_RPC_METHODS
} from '../../shared/fork-bots/fork-gated-methods'
import { forkCallerTokens } from './fork-caller-tokens'
import type { RpcContext } from '../runtime/rpc/core'

export type ForkCaller =
  | { kind: 'owner' }
  | { kind: 'bot'; botId: string; sessionId: string; agent: boolean }
  /** An agent's call to a command that is not gated: nothing is proven about it. */
  | { kind: 'unknown' }

export const FORK_CALLER_TOKEN_REQUIRED = 'fork_caller_token_required'

function tokenParam(rawParams: unknown): string | undefined {
  if (
    typeof rawParams !== 'object' ||
    rawParams === null ||
    !(FORK_CALLER_TOKEN_PARAM in rawParams)
  ) {
    return undefined
  }
  const value = rawParams[FORK_CALLER_TOKEN_PARAM]
  return typeof value === 'string' ? value : undefined
}

export function resolveForkCaller(
  method: string,
  rawParams: unknown,
  caller: RpcCallerIdentity | undefined
): ForkCaller {
  if (!isAgentRpcCaller(caller)) {
    return { kind: 'owner' }
  }
  const grant = forkCallerTokens.resolve(tokenParam(rawParams))
  if (grant) {
    return { kind: 'bot', ...grant }
  }
  if (FORK_GATED_RPC_METHODS.has(method)) {
    throw new Error(
      `${FORK_CALLER_TOKEN_REQUIRED}: ${method} needs the calling bot chat's caller token; run it from the bot's chat, or use the app.`
    )
  }
  return { kind: 'unknown' }
}

// Kept beside each call's context rather than on it, so Orca's context type stays upstream's.
const callerOfContext = new WeakMap<RpcContext, ForkCaller>()

export function setForkCaller(context: RpcContext, caller: ForkCaller): void {
  callerOfContext.set(context, caller)
}

/** Who a call is from; a context the dispatcher never judged (a direct call) is the owner's. */
export function forkCallerOf(context: RpcContext): ForkCaller {
  return callerOfContext.get(context) ?? { kind: 'owner' }
}
