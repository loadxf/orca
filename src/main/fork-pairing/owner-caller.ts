// Decision 40: who counts as the owner on every owner-only check. Where Orca has its window: that
// window, and a phone the owner marked as theirs there. A paired desktop never does (its credential
// sits in a plain file any program there can read), nor a phone it registered. A server with no
// window keeps the rule it had: anything that does not say it is an agent.
import {
  isAgentRpcCaller,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { isYourPhone, windowOwnerRuleOn } from './owner-rule'

/** Whether a paired device's calls are the owner's: on a window host, only a marked phone's own, never
 *  an agent's CLI over its pairing. */
export function pairedDeviceCountsAsOwner(
  caller: Extract<RpcCallerIdentity, { kind: 'paired-device' }>
): boolean {
  return !windowOwnerRuleOn() || (caller.agent !== true && isYourPhone(caller.deviceId))
}

export function isOwnerRpcCaller(caller: RpcCallerIdentity | undefined): boolean {
  if (!windowOwnerRuleOn()) {
    return !isAgentRpcCaller(caller)
  }
  if (caller?.kind === 'desktop') {
    return true
  }
  return caller?.kind === 'paired-device' && pairedDeviceCountsAsOwner(caller)
}
