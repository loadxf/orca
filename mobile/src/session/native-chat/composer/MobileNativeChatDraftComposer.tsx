import { MobileNativeChatComposer } from './MobileNativeChatComposer'
import type { MobileNativeChatComposerProps } from './mobile-native-chat-composer-props'
import { useMobileNativeChatDraft } from './drafts/mobile-native-chat-draft-store'
import { MobileSuggestedReplyHint } from './suggested-replies/MobileSuggestedReplyHint'
import { useMobileSuggestedReplyPrefill } from './suggested-replies/use-mobile-suggested-reply-prefill'

export function MobileNativeChatDraftComposer({
  draftKey,
  sessionId = null,
  ...props
}: Omit<MobileNativeChatComposerProps, 'value'> & {
  draftKey: string | null
  /** The structured chat whose suggested reply may fill this draft. */
  sessionId?: string | null
}): React.JSX.Element {
  const value = useMobileNativeChatDraft(draftKey)
  const suggested = useMobileSuggestedReplyPrefill({
    sessionId,
    draftKey,
    draft: value,
    // Never beside staged attachments or while dictation listens, starts or settles.
    canFill:
      !props.disabled &&
      !props.offline &&
      !props.editSession &&
      !props.micActive &&
      !props.micStarting &&
      !props.micProcessing &&
      !props.attachments?.length &&
      !props.structured?.files.length
  })
  return (
    <>
      {suggested.shown ? <MobileSuggestedReplyHint onClear={suggested.clear} /> : null}
      <MobileNativeChatComposer {...props} value={value} />
    </>
  )
}
