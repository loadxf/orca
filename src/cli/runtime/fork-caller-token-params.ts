import { readInjectedForkCallerToken } from '../../shared/fork-bots/fork-caller-token-env'
import type { RuntimeOrchestrationEnvelope } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'

/** A bot chat's every local call proves its bot and chat (fork-gated-methods.ts), in the request's
 *  envelope, so no command's params have to make room for it. */
export function withForkCallerToken(
  envelope: RuntimeOrchestrationEnvelope
): RuntimeOrchestrationEnvelope {
  const token = readInjectedForkCallerToken()
  return token ? { ...envelope, forkCallerToken: token } : envelope
}
