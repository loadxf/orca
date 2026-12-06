import { useEffect } from 'react'
import {
  dismissNativeChatSuggestedReply,
  nativeChatShowsSuggestedReply,
  nativeChatSuggestedReplyStep
} from '../../../../../../src/shared/native-chat/input/composer/native-chat-suggested-reply-prefill'
import {
  readMobileNativeChatDraftText,
  setMobileNativeChatDraftText
} from '../drafts/mobile-native-chat-draft-store'
import { useMobileSuggestedReply } from './mobile-suggested-reply-store'
import { hasMobileNativeChatInFlightSend } from '../delivery/mobile-native-chat-in-flight-sends'

/** Fills the chat's empty draft with Orca's suggested reply and takes it back untouched when a
 *  turn starts. Returns whether the box shows it and how to clear it. */
export function useMobileSuggestedReplyPrefill(args: {
  sessionId: string | null
  draftKey: string | null
  draft: string
  canFill: boolean
}): { shown: boolean; clear: () => void } {
  const { sessionId, draftKey, draft, canFill } = args
  const offer = useMobileSuggestedReply(sessionId)
  const offerId = offer?.id
  const offerText = offer?.text
  useEffect(() => {
    if (!draftKey) {
      return
    }
    // The store's own text: the draft prop can lag a fill this effect made a moment ago.
    const step = nativeChatSuggestedReplyStep(
      draftKey,
      offerId !== undefined && offerText !== undefined ? { id: offerId, text: offerText } : null,
      readMobileNativeChatDraftText(draftKey),
      // A send still out may come back into this box; it must find it as the person left it.
      canFill && !hasMobileNativeChatInFlightSend(draftKey)
    )
    if (step.kind !== 'none') {
      setMobileNativeChatDraftText(draftKey, step.kind === 'set' ? step.text : '')
    }
  }, [draftKey, offerId, offerText, draft, canFill])
  return {
    shown: draftKey !== null && nativeChatShowsSuggestedReply(draftKey, draft),
    clear: () => {
      if (draftKey) {
        dismissNativeChatSuggestedReply(draftKey)
        setMobileNativeChatDraftText(draftKey, '')
      }
    }
  }
}
