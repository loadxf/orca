import { readInjectedForkCallerToken } from '../../shared/fork-bots/fork-caller-token-env'
import {
  FORK_CALLER_AWARE_RPC_METHODS,
  FORK_CALLER_TOKEN_PARAM,
  FORK_GATED_RPC_METHODS
} from '../../shared/fork-bots/fork-gated-methods'

/** A bot chat's call to a gated or caller-aware command proves its bot and chat (fork-gated-methods.ts). */
export function withForkCallerToken(method: string, params: unknown): unknown {
  const token = readInjectedForkCallerToken()
  if (
    !token ||
    !(FORK_GATED_RPC_METHODS.has(method) || FORK_CALLER_AWARE_RPC_METHODS.has(method))
  ) {
    return params
  }
  const base = typeof params === 'object' && params !== null ? params : {}
  return { ...base, [FORK_CALLER_TOKEN_PARAM]: token }
}
