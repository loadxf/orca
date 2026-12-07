import { useContext } from 'react'
import { Pressable, View } from 'react-native'
import { Pencil } from 'lucide-react-native'
import { MobileNativeChatRewindContext } from './mobile-native-chat-rewind-context'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { pressedStyle, radii } from '../../../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../../../theme/themed-styles'
import { useMobileColors } from '../../../../theme/use-mobile-color-scheme'
import { MobileNativeChatRowOverlaysContext } from './mobile-native-chat-row-overlays'
import { paddedIconButton } from '../../../../components/code-presentation/MobileSourceCopyButton'

/** Edit beside the person's message: the chat goes back to just before it and it returns to the
 *  composer; renders nothing where the chat can't go back to it. */
export function MobileNativeChatRewindButton({ itemId }: { itemId: string }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const rewind = useContext(MobileNativeChatRewindContext)
  const { openRewind } = useContext(MobileNativeChatRowOverlaysContext)
  if (!rewind?.eligibleItemIds.has(itemId)) {
    return null
  }
  // Offered only while the chat can rewind now; its slot stays so the row never jumps at turn start or end.
  if (rewind.disabledReason !== null) {
    return <View style={styles.button} />
  }
  const label = t('fork.messageActions.edit', 'Edit message')
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && pressedStyle]}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => openRewind(itemId)}
    >
      <Pencil size={16} color={colors.textMuted} />
    </Pressable>
  )
}

// Padded to a 44 pt target like the reply's actions: the page ignores hitSlop.
const stylesSheet = themedStyleSheet(() => ({
  button: { ...paddedIconButton, borderRadius: radii.control }
}))
