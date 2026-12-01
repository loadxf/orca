// Decision 40, the part a journal reader needs: whether Orca has its window (so only it and a phone
// marked there are the owner), and which phones were marked. It imports nothing of the runtime.
import type { AgentJournalTypedBy } from '../../shared/agent-session/journal/agent-journal-typed-by'

// Null until startup finds Orca has its window; then which phones were marked there.
let markedPhone: ((deviceId: string) => boolean) | null = null

/** Set at startup where Orca has its window; never for `orca serve` and orcad. The marks are passed
 *  in so the checks that import this don't pull in the fork's store. */
export function applyWindowOwnerRule(isMarkedPhone: ((deviceId: string) => boolean) | null): void {
  markedPhone = isMarkedPhone
}

export function windowOwnerRuleOn(): boolean {
  return markedPhone !== null
}

export function isYourPhone(deviceId: string): boolean {
  return markedPhone?.(deviceId) ?? false
}

/** A message typed on a paired device is the owner's: on a window host, only from a marked phone, never
 *  an agent's CLI over a pairing; elsewhere, a device on the host's own account, as before. */
export function deviceTypedAsOwner(typedBy: AgentJournalTypedBy): boolean {
  if (typedBy.by === 'host') {
    return true
  }
  if (!windowOwnerRuleOn()) {
    return typedBy.own === true
  }
  return typedBy.by === 'device' && isYourPhone(typedBy.deviceId)
}
