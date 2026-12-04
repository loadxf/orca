import { Text, View } from 'react-native'
import { Workflow } from 'lucide-react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'

/** Takes the composer's place in a worker's chat, which only its bot or parent agent talks to. */
export function MobileWorkerChatNote(): React.JSX.Element {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  return (
    <View style={styles.root} testID="mobile-worker-chat-note">
      <Workflow size={14} color={colors.textMuted} />
      <Text style={styles.text}>
        {t(
          'fork.workerChat.note',
          'This is a worker chat. To change its work, message the bot or the agent that started it.'
        )}
      </Text>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: colors.bgRaised
  },
  text: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary
  }
}))
