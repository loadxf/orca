import { Text, View } from 'react-native'
import { FolderKanban } from 'lucide-react-native'
import { formatAgentTypeLabel } from '../../../src/shared/agent-status/presentation/agent-type-label'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileForkChatContext } from './mobile-fork-chat-context'
import { MobileChatConditionBadge, mobileChatConditionLabel } from './MobileChatConditionBadge'
import { useMobileChatUsageSummary } from './use-mobile-chat-usage-summary'

/** `onResolve` makes a Resolve state the button that asks the chat to fix its last run. */
export function MobileChatProjectFooter({
  onResolve
}: {
  onResolve?: () => void
}): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const chat = useMobileForkChatContext()
  const usage = useMobileChatUsageSummary(chat?.hostId, chat?.agent)
  const projectName = chat?.projectName?.trim()
  const condition = chat?.condition
  const press = condition === 'resolve' ? onResolve : undefined
  if (!projectName && !usage && !condition) {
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
      {/* Outside the composer, so the chat's state shows while the box is folded. */}
      {condition ? (
        <View
          accessible={!press}
          accessibilityLabel={press ? undefined : mobileChatConditionLabel(t, condition)}
          style={styles.status}
        >
          <MobileChatConditionBadge condition={condition} onPress={press} />
        </View>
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
    flexShrink: 1,
    fontVariant: ['tabular-nums']
  },
  // The words truncate first, so the state never leaves a narrow screen.
  status: {
    marginLeft: 'auto',
    flexShrink: 0
  }
}))
