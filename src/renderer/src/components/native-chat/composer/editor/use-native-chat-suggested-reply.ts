import { useEffect } from 'react'
import type { NativeChatComposerInput } from './native-chat-composer-input'
import {
  dismissNativeChatSuggestedReply,
  nativeChatShowsSuggestedReply,
  nativeChatSuggestedReplyStep,
  type NativeChatSuggestedReplyOffer
} from '../../../../../../shared/native-chat/input/composer/native-chat-suggested-reply-prefill'

/** Fills the empty box with Orca's suggested reply, selected so typing replaces it, and takes it
 *  back untouched when a turn starts. Returns whether the box shows it and how to clear it. */
export function useNativeChatSuggestedReply(args: {
  scopeKey: string
  offer: NativeChatSuggestedReplyOffer | undefined
  draft: string
  inputRef: React.RefObject<NativeChatComposerInput | null>
  isComposing: () => boolean
  /** Publishes the editor's new value as the draft, as typing does. */
  publish: (input: NativeChatComposerInput) => void
}): { shown: boolean; clear: () => void } {
  const { scopeKey, offer, draft, inputRef, isComposing, publish } = args
  const offerId = offer?.id
  const offerText = offer?.text
  useEffect(() => {
    const input = inputRef.current
    if (!input) {
      return
    }
    // The editor's own value: a draft prop can lag a fill this effect made a moment ago.
    const step = nativeChatSuggestedReplyStep(
      scopeKey,
      offerId !== undefined && offerText !== undefined ? { id: offerId, text: offerText } : null,
      input.value,
      !isComposing() && !input.disabled
    )
    if (step.kind === 'none') {
      return
    }
    input.value = step.kind === 'set' ? step.text : ''
    publish(input)
    if (step.kind === 'set') {
      input.select()
    }
  }, [scopeKey, offerId, offerText, draft, inputRef, isComposing, publish])
  return {
    shown: nativeChatShowsSuggestedReply(scopeKey, draft),
    clear: () => {
      const input = inputRef.current
      dismissNativeChatSuggestedReply(scopeKey)
      if (input) {
        input.value = ''
        publish(input)
        input.focus()
      }
    }
  }
}
