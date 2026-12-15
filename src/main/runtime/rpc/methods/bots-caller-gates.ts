// Which bot changes an agent's CLI may not make; the owner's Orca and phone make them all.
import { InvalidArgumentError, type RpcContext } from '../core'
import { isAgentRpcCaller } from '../callers/rpc-caller-identity'
import { isOwnerRpcCaller } from '../../../fork-pairing/owner-caller'
import type { BotItemOwnerActor } from '../../../bots/bot-items-input'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { willyAuthority } from '../../../fork-assistant/willy-owner-authority'

/** Buttons in the owner's Orca; an agent's CLI never presses them, nor a paired desktop or a phone
 *  not marked as the owner's (decision 40). */
export function ownerOnly(context: Pick<RpcContext, 'caller'>, refusal: string): void {
  if (!isOwnerRpcCaller(context.caller)) {
    throw new InvalidArgumentError(refusal)
  }
}

export function ownerBusinessOnly(context: RpcContext, method: string, refusal: string): void {
  if (!willyAuthority(forkCallerOf(context), method)) {
    ownerOnly(context, refusal)
  }
}

/** A person at any window or phone paired here, not an agent: for what a paired window does for itself. */
export function personOnly(context: RpcContext, refusal: string): void {
  if (isAgentRpcCaller(context.caller)) {
    throw new InvalidArgumentError(refusal)
  }
}

export function botItemOwnerActor(context: RpcContext): BotItemOwnerActor {
  ownerOnly(context, 'Only your owner changes items this way, in Orca.')
  context.runtime.bots.assertEnabled()
  return context.pairedDeviceId
    ? { kind: 'owner', device: context.pairedDeviceId }
    : { kind: 'owner' }
}
