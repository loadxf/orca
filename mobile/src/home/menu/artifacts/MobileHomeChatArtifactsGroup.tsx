import { ArrowUpRight, MessageSquare } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, Pressable } from 'react-native'
import { canonicalExecutionHostId } from '../../../../../src/shared/execution-host/execution-host'
import { chatPaneKey } from '../../../../../src/shared/agent-session/view/chat-pane-address'
import { ListGroup, ListRow, SectionHeader } from '../../../components/list/ListGroup'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { useOpenMobileSession } from '../../../session/use-open-mobile-session'
import { spacing } from '../../../theme/mobile-theme'
import { useMobileColors } from '../../../theme/use-mobile-color-scheme'
import { formatTimeAgo } from '../../../worktree/agent-lineage/agent-row-display'
import type { MobileChatArtifact } from './mobile-artifacts-read'

/** Pages a computer's chats published to claude.ai; a row opens its page, its chat button the chat. */
export function MobileHomeChatArtifactsGroup(props: {
  hostId: string
  artifacts: readonly MobileChatArtifact[]
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const openMobileSession = useOpenMobileSession()
  const [now] = useState(Date.now)
  const openChat = (chat: NonNullable<MobileChatArtifact['chat']>) => {
    const executionHost = canonicalExecutionHostId(chat.executionHostId)
    openMobileSession({
      hostId: props.hostId,
      worktreeId: chat.workspaceId,
      paneKey: chatPaneKey(chat.sessionId),
      ...(chat.name ? { name: chat.name } : {}),
      // Only a runtime server's workspace needs its server named; the computer's own need not.
      ...(executionHost?.startsWith('runtime:') ? { executionHost } : {}),
      standalone: true
    })
  }
  return (
    <>
      <SectionHeader title={t('home.artifacts.fromChats', 'Published from chats')} />
      <ListGroup>
        {props.artifacts.map((artifact) => {
          const { chat } = artifact
          const published =
            artifact.publishedAt <= 0
              ? null
              : now - artifact.publishedAt < 60_000
                ? t('home.artifacts.publishedJustNow', 'Published just now')
                : t('home.artifacts.publishedAgo', 'Published {{ago}} ago', {
                    ago: formatTimeAgo(artifact.publishedAt, now, t)
                  })
          const subtitle = [chat?.name, published].filter(Boolean).join(' · ')
          return (
            <ListRow
              key={artifact.url}
              title={artifact.title}
              emphasis="content"
              subtitle={subtitle || undefined}
              accessory={
                chat ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('home.artifacts.openChat', 'Open the chat')}
                    hitSlop={spacing.sm}
                    onPress={(event) => {
                      // On web the row's own press would also open the page.
                      event.stopPropagation()
                      openChat(chat)
                    }}
                  >
                    <MessageSquare size={17} color={colors.textSecondary} strokeWidth={2} />
                  </Pressable>
                ) : (
                  <ArrowUpRight size={15} color={colors.textMuted} strokeWidth={2.2} />
                )
              }
              accessibilityRole="link"
              accessibilityActions={
                chat
                  ? [{ name: 'openChat', label: t('home.artifacts.openChat', 'Open the chat') }]
                  : undefined
              }
              onAccessibilityAction={(event) => {
                if (chat && event.nativeEvent.actionName === 'openChat') {
                  openChat(chat)
                }
              }}
              onPress={() => void Linking.openURL(artifact.url)}
            />
          )
        })}
      </ListGroup>
    </>
  )
}
