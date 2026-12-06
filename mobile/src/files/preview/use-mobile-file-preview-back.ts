import { useCallback, useRef, useState } from 'react'
import { useBackClaim } from '../../navigation/use-back-claim'
import { usePageLeaveGuard } from '../../components/nav-bar/page-leave-guards'

export type MobileFilePreviewBack = {
  confirmingDiscard: boolean
  /** Returns true when it handled the request, which is what a hardware back press reads. */
  requestBack: () => boolean
  stay: () => void
  discard: () => void
}

// Use ConfirmModal: React Native Web’s Alert.alert is a no-op, leaving Back with an unsaved draft unanswered.
// Claim Back through the platform seam; route handoff back asks the shell to pop the page’s native screen.
export function useMobileFilePreviewBack(options: {
  hasUnsavedDraft: boolean
  leave: () => void
  // Runs before leaving with a discarded draft, so it is not offered back later.
  onDiscard?: () => void
}): MobileFilePreviewBack {
  const { hasUnsavedDraft, leave, onDiscard } = options
  const [asking, setAsking] = useState(false)
  const [askedAbout, setAskedAbout] = useState(hasUnsavedDraft)
  // Set while the prompt answers New chat rather than Back: Discard then goes on to New chat.
  const leaveTo = useRef<(() => void) | null>(null)

  // Clear asking during render when the draft disappears; an effect would flash the old prompt and retaining the flag would reopen it on the next edit.
  if (askedAbout !== hasUnsavedDraft) {
    setAskedAbout(hasUnsavedDraft)
    if (!hasUnsavedDraft) {
      setAsking(false)
    }
  }

  const confirmingDiscard = asking && hasUnsavedDraft

  const requestBack = useCallback(() => {
    leaveTo.current = null
    if (hasUnsavedDraft) {
      setAsking(true)
      return true
    }
    leave()
    return true
  }, [hasUnsavedDraft, leave])

  const stay = useCallback(() => {
    leaveTo.current = null
    setAsking(false)
  }, [])

  const discard = useCallback(() => {
    setAsking(false)
    onDiscard?.()
    const next = leaveTo.current ?? leave
    leaveTo.current = null
    next()
  }, [leave, onDiscard])

  useBackClaim(requestBack)
  // New chat from the side column asks about an unsaved edit first, as Back does.
  usePageLeaveGuard(
    hasUnsavedDraft
      ? (proceed) => {
          leaveTo.current = proceed
          setAsking(true)
          return true
        }
      : null
  )

  return { confirmingDiscard, requestBack, stay, discard }
}
