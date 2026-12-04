import { Text, View } from 'react-native'
import { FolderKanban } from 'lucide-react-native'
import { formatAgentTypeLabel } from '../../../src/shared/agent-status/presentation/agent-type-label'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileForkChatContext } from './mobile-fork-chat-context'
import { useMobileChatUsageSummary } from './use-mobile-chat-usage-summary'

export function MobileChatProjectFooter(): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const chat = useMobileForkChatContext()
  const usage = useMobileChatUsageSummary(chat?.hostId, chat?.agent)
  const projectName = chat?.projectName?.trim()
  if (!projectName && !usage) {
    return null
  }
  return (
    <View style={styles.root} testID="mobile-chat-project-footer">
      {projectName ? (
        <>
          <FolderKanban size={11} color={colors.textMuted} />
          <Text style={styles.label} numberOfLines={1}>
            {t('fork.composer.projectLabel', 'Project: {{name}}', { name: projectName })}
          </Text>
        </>
      ) : null}
      {usage ? (
        <Text style={styles.usage} numberOfLines={1} testID="mobile-chat-usage">
          {projectName ? '· ' : ''}
          {t('fork.composer.usageLabel', '{{provider}} usage {{summary}}', {
            provider: formatAgentTypeLabel(chat?.agent ?? ''),
            summary: usage
          })}
        </Text>
      ) : null}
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
  },
  usage: {
    fontSize: 11,
    color: colors.textMuted,
    flexShrink: 0,
    fontVariant: ['tabular-nums']
  }
}))
