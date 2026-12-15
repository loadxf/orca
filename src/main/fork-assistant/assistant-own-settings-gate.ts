// The assistant's own settings (Always allow, what powers it, quiet hours and limits, routines) say
// what it may do unasked, so only the person changes them, judged by a strict allowlist: the Orca
// window, or a phone paired straight to this computer and marked as theirs in that window. Nothing
// else: no agent, bot or plugin, no paired computer (even a marked one, whose scripts may not say
// they are agents), no phone a paired computer registered, and no caller at all on a host without a
// window (`orca serve`, orcad), which has no marks to trust. Refused before the ask-first hold, so the
// assistant can never queue a change to its own powers for approval either.
import type { RpcContext } from '../runtime/rpc/core'
import { isYourDevice, windowOwnerRuleOn } from '../fork-pairing/owner-rule'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { willyAuthority } from './willy-owner-authority'
import { WILLY_ASSISTANT_BUSINESS_SETTINGS } from './willy-business-routes'

export const ASSISTANT_OWN_SETTINGS_METHODS: ReadonlySet<string> = new Set([
  'bots.fork.assistantSettings',
  'bots.fork.setAssistantAlwaysAllow',
  'bots.fork.setAssistantToolFreeAgent',
  'bots.fork.setAssistantLimits',
  'bots.fork.setAssistantRoutines',
  'bots.fork.setAssistantFollowUps',
  'bots.fork.checkAssistantProvider',
  'bots.fork.reviewAssistantChatsNow'
])

export const ASSISTANT_OWN_SETTINGS_OWNER_ONLY =
  'assistant_own_settings_owner_only: only you change the assistant\u2019s own settings, in the Orca window or on a phone marked as yours there; no agent, bot or other computer can.'

type GateContext = Pick<RpcContext, 'caller' | 'callerScope'>

/** The window's own calls: only in-process IPC from its main frame is stamped `desktop`, and never with
 *  a paired scope. */
function fromWindow({ caller, callerScope }: GateContext): boolean {
  return caller?.kind === 'desktop' && (callerScope === undefined || callerScope.kind === 'owner')
}

/** A phone paired straight to this windowed computer (not delegated by a paired one), not an agent's
 *  CLI over its pairing, and marked as the owner's in the window. */
function fromMarkedPhone({ caller, callerScope }: GateContext): boolean {
  return (
    windowOwnerRuleOn() &&
    caller?.kind === 'paired-device' &&
    caller.agent !== true &&
    callerScope?.kind === 'mobile' &&
    callerScope.delegated !== true &&
    isYourDevice(caller.deviceId)
  )
}

/** Refuses every caller but the person; a no-op for any other method. */
export function assertAssistantOwnSettingsCaller(method: string, context: GateContext): void {
  if (
    ASSISTANT_OWN_SETTINGS_METHODS.has(method) &&
    !fromWindow(context) &&
    !fromMarkedPhone(context) &&
    !(
      WILLY_ASSISTANT_BUSINESS_SETTINGS.has(method) && willyAuthority(forkCallerOf(context), method)
    )
  ) {
    throw new Error(ASSISTANT_OWN_SETTINGS_OWNER_ONLY)
  }
}
