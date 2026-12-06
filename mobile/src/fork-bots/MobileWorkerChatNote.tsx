import { useContext } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Workflow } from 'lucide-react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { pressedStyle } from '../theme/mobile-theme'
import { MobileAgentMessageOpenContext } from '../session/native-chat/transcript/agent-messages/mobile-agent-message-context'
import { useMobileWorkerChatParent } from '../session/tabs/mobile-worker-auto-close'
import { agentMessageSenderCanOpen } from '../../../src/shared/agent-session/view/messages/agent-message-presentation'

/** Takes the composer's place in a worker's chat, which only its bot or parent agent talks to; links
 *  to the chat that started it, where the person directs the work. */
export function MobileWorkerChatNote({
  sessionId
}: {
  sessionId: string | null
}): React.JSX.Element {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const openSender = useContext(MobileAgentMessageOpenContext)
  const parent = useMobileWorkerChatParent(sessionId)
  const sender = parent ? { party: parent, name: null } : null
  const open =
    sender && openSender && agentMessageSenderCanOpen(sender)
      ? () => openSender({ kind: 'agent', senders: [sender], orchestration: null }, sender)
      : null
  return (
    <View style={styles.root} testID="mobile-worker-chat-note">
      <Workflow size={14} color={colors.textMuted} />
      <View style={styles.body}>
        <Text style={styles.text}>
          {t(
            'fork.workerChat.note',
            'This is a worker chat. To change its work, message the bot or the agent that started it.'
          )}
        </Text>
        {open ? (
          <Pressable accessibilityRole="link" hitSlop={8} onPress={open}>
            {({ pressed }) => (
              <Text style={[styles.link, pressed && styles.linkPressed]}>
                {t('fork.workerChat.openParent', 'Open the chat that started it')}
              </Text>
            )}
          </Pressable>
        ) : null}
      </View>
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
  body: { flex: 1, gap: 6, alignItems: 'flex-start' },
  text: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary
  },
  link: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.accentBlue
  },
  linkPressed: pressedStyle
}))
