// Decision 40: who counts as the owner on every owner-only check. Where Orca has its window: that
// window, and a phone or paired computer the owner marked as theirs there. Nothing else paired does,
// nor a phone a paired computer registered (that computer holds its credential). A server with no
// window keeps the rule it had: anything that does not say it is an agent.
import {
  isAgentRpcCaller,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { isYourDevice, windowOwnerRuleOn } from './owner-rule'

/** Whether a paired device's calls are the owner's: on a window host, only a marked device's own, never
 *  an agent's CLI over its pairing. */
export function pairedDeviceCountsAsOwner(
  caller: Extract<RpcCallerIdentity, { kind: 'paired-device' }>
): boolean {
  return !windowOwnerRuleOn() || (caller.agent !== true && isYourDevice(caller.deviceId))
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
