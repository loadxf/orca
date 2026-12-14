// Decision 40 for what phones newly reach: a phone acts as the owner only when it is marked as yours
// in the window. Two places would otherwise let an unmarked phone through: plugin switches, which
// can start code on the computer, and a relayed owner-only command, which a windowless server takes
// as the owner's because it cannot tell who sent it.
import type { RpcCallerIdentity } from '../runtime/rpc/callers/rpc-caller-identity'
import type { RpcCallerScope } from '../runtime/rpc/callers/rpc-caller-scope'
import { FORK_GATED_RPC_METHODS } from '../../shared/fork-bots/fork-gated-methods'
import { FORK_OWNER_ONLY } from '../fork-bots/fork-owner-only'
import { isOwnerRpcCaller } from './owner-caller'

const MARK_THIS_PHONE =
  'use the Orca window, or mark this phone as yours there (Settings → Mobile).'

/** Refuses a phone that is not the owner's: a phone registered by a paired computer never is. The
 *  window and the CLI, and paired computers, keep their own checks. */
export function assertPhoneIsOwner(
  context: { caller?: RpcCallerIdentity; callerScope?: RpcCallerScope },
  method: string
): void {
  const scope = context.callerScope
  if (scope?.kind !== 'mobile') {
    return
  }
  if (scope.delegated === true || !isOwnerRpcCaller(context.caller)) {
    throw new Error(`${FORK_OWNER_ONLY}: ${method} is the owner's; ${MARK_THIS_PHONE}`)
  }
}

// The owner's item panel, which every server refuses to anything but the owner (botItemOwnerActor):
// a windowless one would take an unmarked phone's read or answer as the owner's.
const BOT_ITEM_OWNER_METHODS: ReadonlySet<string> = new Set([
  'bots.items.owner.list',
  'bots.items.owner.show',
  'bots.items.owner.status',
  'bots.items.owner.snooze',
  'bots.items.owner.opened',
  'bots.items.owner.comment'
])

/** Why this computer won't relay a phone's owner-only command to a server; null when it may. */
export function phoneRelayOwnerRefusal(method: string, deviceId: string): string | null {
  if (!FORK_GATED_RPC_METHODS.has(method) && !BOT_ITEM_OWNER_METHODS.has(method)) {
    return null
  }
  return isOwnerRpcCaller({ kind: 'paired-device', deviceId })
    ? null
    : `${FORK_OWNER_ONLY}: ${method} is the owner's; ${MARK_THIS_PHONE}`
}
