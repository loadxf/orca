import { Pressable, Text, View } from 'react-native'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../../../theme/themed-styles'
import { stylesSheet } from '../../mobile-native-chat-view-styles'

/** The line above the composer saying its text is Orca's suggestion, with one tap to clear it. */
export function MobileSuggestedReplyHint({ onClear }: { onClear: () => void }): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  return (
    <View style={styles.inputLockStatusRow}>
      <Text style={styles.inputLockStatus}>
        {t('fork.suggestedReplies.hint', 'Suggested reply. Edit it or send it as it is.')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onClear}
        style={({ pressed }) => [styles.retryPill, pressed && styles.retryPillPressed]}
      >
        <Text style={styles.retryPillLabel}>{t('fork.suggestedReplies.clear', 'Clear')}</Text>
      </Pressable>
    </View>
  )
}
