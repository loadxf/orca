import { AppState } from 'react-native'
import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex } from '@noble/hashes/utils'

// Frames read right after a return from the background were buffered while suspended, when provider push already ran.
const RESUME_BURST_MS = 1_000
let resumedAt = 0
// Only a real suspension buffers frames; Control Center and Face ID pass through inactive alone.
let backgrounded = AppState.currentState === 'background'
let watchers = 0
let subscription: { remove: () => void } | null = null

export function watchSocketAlertResume(): () => void {
  watchers++
  // Unwatched, state changes went unseen; a fresh socket holds no buffered frames, so resumedAt stands.
  if (!subscription) {
    backgrounded = AppState.currentState === 'background'
  }
  subscription ??= AppState.addEventListener('change', (state) => {
    if (state === 'background') {
      backgrounded = true
    } else if (state === 'active' && backgrounded) {
      backgrounded = false
      resumedAt = Date.now()
    }
  })
  let stopped = false
  return () => {
    if (stopped) {
      return
    }
    stopped = true
    watchers--
    if (watchers === 0) {
      subscription?.remove()
      subscription = null
    }
  }
}

/** Read as a frame arrives: open and past a resume burst, the socket alert is shown at once instead of waiting on its provider copy. */
export function isLiveForegroundSocketAlert(): boolean {
  return AppState.currentState === 'active' && Date.now() - resumedAt >= RESUME_BURST_MS
}

/** The gateway's APNs collapse id and FCM tag for this alert, so whichever copy lands second replaces the first. */
export function providerNotificationIdentifier(
  hostFingerprint: string,
  event: { notificationId?: string; notificationEpoch?: string; notificationSeq?: number }
): string {
  const identity = event.notificationId || [event.notificationEpoch, event.notificationSeq]
  return bytesToHex(sha256(JSON.stringify([hostFingerprint, identity])))
}
