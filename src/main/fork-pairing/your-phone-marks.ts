// The phones the owner marked as theirs in the Orca window, kept in the fork's store per profile.
import { getActiveForkStore } from '../fork-store/fork-store'

const YOUR_PHONE_KIND = 'pairing.yourPhone'

export function isMarkedPhone(deviceId: string): boolean {
  try {
    return getActiveForkStore().read(YOUR_PHONE_KIND, deviceId) !== undefined
  } catch {
    // No fork store: nothing was marked.
    return false
  }
}

/** Only from the window's own IPC; the caller has checked the phone was paired here. */
export function markYourPhone(deviceId: string, yours: boolean): void {
  const store = getActiveForkStore()
  if (yours) {
    store.write(YOUR_PHONE_KIND, deviceId, { markedAt: Date.now() })
  } else {
    store.delete(YOUR_PHONE_KIND, deviceId)
  }
}
