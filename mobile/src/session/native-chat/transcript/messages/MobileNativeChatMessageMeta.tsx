import { View } from 'react-native'
import type { NativeChatMessage } from '../../../../../../src/shared/native-chat/native-chat-types'
import { nativeChatMessageCopyText } from '../../../../../../src/shared/native-chat/transcript/messages/native-chat-message-copy-text'
import { deriveNativeChatRowContent } from '../../../../../../src/shared/native-chat/transcript/row-content/native-chat-row-content'
import { MobileNativeChatRewindButton } from '../message-actions/MobileNativeChatRewindButton'
import { MobileNativeChatResponseActions } from '../message-actions/MobileNativeChatResponseActions'
import { stylesSheet } from './mobile-native-chat-message-styles'
import { useThemedStyles } from '../../../../theme/themed-styles'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { MobileSourceCopyButton } from '../../../../components/code-presentation/MobileSourceCopyButton'

/** A reply's Copy, Retry and ⋯ (its time, fork and the rest); your own message shows Copy and Edit. */
export function MobileNativeChatMessageMeta({
  message,
  rewindable
}: {
  message: NativeChatMessage
  rewindable?: true
}): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  if (message.role === 'user') {
    const words = nativeChatMessageCopyText(message)
    return rewindable || words ? (
      <View style={styles.meta}>
        <View style={styles.metaActions}>
          {words ? (
            <MobileSourceCopyButton
              key={message.id}
              text={words}
              padded
              accessibilityLabel={t('chat.message.copyMessage', 'Copy message')}
            />
          ) : null}
          {rewindable ? <MobileNativeChatRewindButton itemId={message.id} /> : null}
        </View>
      </View>
    ) : null
  }
  // A row of tool work alone says nothing to act on; an image or visual reply still has ⋯.
  const content = deriveNativeChatRowContent(message.blocks)
  if (!content.hasText && !content.hasImages) {
    return null
  }
  return (
    <View style={[styles.meta, styles.metaReply]}>
      <View style={styles.metaReplyActions}>
        <MobileNativeChatResponseActions
          message={message}
          copyText={nativeChatMessageCopyText(message)}
        />
      </View>
    </View>
  )
}
