import { Text, View } from 'react-native'
import { FolderKanban } from 'lucide-react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileForkChatContext } from './mobile-fork-chat-context'

export function MobileChatProjectFooter(): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const chat = useMobileForkChatContext()
  const projectName = chat?.projectName?.trim()
  if (!projectName) {
    return null
  }
  return (
    <View style={styles.root} testID="mobile-chat-project-footer">
      <FolderKanban size={11} color={colors.textMuted} />
      <Text style={styles.label} numberOfLines={1}>
        {t('fork.composer.projectLabel', 'Project: {{name}}', { name: projectName })}
      </Text>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingTop: 4
  },
  label: {
    fontSize: 11,
    color: colors.textMuted,
    flexShrink: 1
  }
}))
