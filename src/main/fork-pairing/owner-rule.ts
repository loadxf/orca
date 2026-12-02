// Decision 40, the part a journal reader needs: whether Orca has its window (so only it and a phone or
// computer marked there are the owner), and which devices were marked. It imports nothing of the runtime.
import type { AgentJournalTypedBy } from '../../shared/agent-session/journal/agent-journal-typed-by'

// Null until startup finds Orca has its window; then which devices were marked there.
let markedDevice: ((deviceId: string) => boolean) | null = null

/** Set at startup where Orca has its window; never for `orca serve` and orcad. The marks are passed
 *  in so the checks that import this don't pull in the fork's store. */
export function applyWindowOwnerRule(isMarkedDevice: ((deviceId: string) => boolean) | null): void {
  markedDevice = isMarkedDevice
}

export function windowOwnerRuleOn(): boolean {
  return markedDevice !== null
}

export function isYourDevice(deviceId: string): boolean {
  return markedDevice?.(deviceId) ?? false
}

/** A message typed on a paired device is the owner's: on a window host, only from a marked device, never
 *  an agent's CLI over a pairing; elsewhere, a device on the host's own account, as before. */
export function deviceTypedAsOwner(typedBy: AgentJournalTypedBy): boolean {
  if (typedBy.by === 'host') {
    return true
  }
  if (!windowOwnerRuleOn()) {
    return typedBy.own === true
  }
  return typedBy.by === 'device' && isYourDevice(typedBy.deviceId)
}
