// Who a call is from, as the fork's gated commands judge it: the person (app or phone), or a bot's
// chat or agent proven by its caller token. An agent with no valid token is refused on those commands,
// and so is a paired desktop or a phone not marked as the owner's (decision 40).
import {
  isAgentRpcCaller,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import {
  FORK_CALLER_TOKEN_PARAM,
  FORK_GATED_RPC_METHODS
} from '../../shared/fork-bots/fork-gated-methods'
import { forkCallerTokens, type ForkCallerGrant } from './fork-caller-tokens'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import { FORK_OWNER_ONLY } from './fork-owner-only'
import type { RpcContext } from '../runtime/rpc/core'

export type ForkCaller =
  | { kind: 'owner' }
  | ({ kind: 'bot' } & ForkCallerGrant)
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

/** `envelopeToken`: the token the CLI sends on every call; one in the params is an older CLI's. */
export function resolveForkCaller(
  method: string,
  rawParams: unknown,
  caller: RpcCallerIdentity | undefined,
  envelopeToken?: unknown
): ForkCaller {
  if (isOwnerRpcCaller(caller)) {
    return { kind: 'owner' }
  }
  if (!isAgentRpcCaller(caller)) {
    if (FORK_GATED_RPC_METHODS.has(method)) {
      throw new Error(
        `${FORK_OWNER_ONLY}: ${method} is the owner's; use the Orca window, or a phone or computer marked as yours there.`
      )
    }
    return { kind: 'unknown' }
  }
  const token = typeof envelopeToken === 'string' ? envelopeToken : tokenParam(rawParams)
  const grant = forkCallerTokens.resolve(token)
  if (grant) {
    return { kind: 'bot', ...grant }
  }
  if (
    FORK_GATED_RPC_METHODS.has(method) ||
    (caller?.kind === 'local-cli' && forkCallerTokens.isProviderCredential(token))
  ) {
    throw new Error(
      `${FORK_CALLER_TOKEN_REQUIRED}: ${method} needs the calling bot chat's caller token; run it from the bot's chat, or use the app.`
    )
  }
  return { kind: 'unknown' }
}

// Kept on the call's context under a private key, so Orca's context type stays upstream's. Enumerable,
// so the copies the dispatcher hands handlers (`{ ...context, ... }`) carry it.
const FORK_CALLER = Symbol('forkCaller')

export function setForkCaller(context: Pick<RpcContext, 'caller'>, caller: ForkCaller): void {
  Object.defineProperty(context, FORK_CALLER, { value: caller, enumerable: true })
}

function isForkCaller(value: unknown): value is ForkCaller {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    (value.kind === 'owner' || value.kind === 'bot' || value.kind === 'unknown')
  )
}

/** Who a call is from. A context the dispatcher never judged is the owner's only when the owner made
 *  it: an agent's call that lost its judgment proves nothing. */
export function forkCallerOf(context: Pick<RpcContext, 'caller'>): ForkCaller {
  const judged: unknown = Object.getOwnPropertyDescriptor(context, FORK_CALLER)?.value
  if (isForkCaller(judged)) {
    return judged
  }
  return isOwnerRpcCaller(context.caller) ? { kind: 'owner' } : { kind: 'unknown' }
}
