import { Pressable, Text, View } from 'react-native'
import { rowNeedsYou, type AgentListRow } from '../../agents/agent-list-rows'
import { mobileBotAvatarSource } from '../../bots/host-bot-row-facts'
import { MobileBotAvatar } from '../../bots/MobileBotAvatar'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { pressedStyle, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { menuListStylesSheet } from './menu-list-styles'

export const RECENT_CHATS_SHOWN = 10

/** The menu's Recents: the latest chats on every computer, and View all under them. */
export function MobileHomeRecentChats(props: {
  rows: readonly AgentListRow[]
  onOpen: (row: AgentListRow) => void
  /** Absent where the list already shows every chat. */
  onViewAll?: () => void
}) {
  const t = useMobileTranslation()
  const list = useThemedStyles(menuListStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const shown = props.onViewAll ? props.rows.slice(0, RECENT_CHATS_SHOWN) : props.rows
  return (
    <>
      <Text style={list.heading} accessibilityRole="header">
        {t('home.menu.recent', 'Recents')}
      </Text>
      {shown.length === 0 ? (
        <Text style={styles.empty}>{t('home.menu.noChats', 'No open chats yet.')}</Text>
      ) : (
        <>
          <MobileHomeChatList rows={shown} onOpen={props.onOpen} />
          {props.onViewAll ? (
            <Pressable
              accessibilityRole="link"
              onPress={props.onViewAll}
              hitSlop={{ top: 8, bottom: 8 }}
              style={({ pressed }) => [styles.viewAll, pressed && pressedStyle]}
            >
              <Text style={styles.viewAllText}>{t('home.menu.viewAll', 'View all')}</Text>
            </Pressable>
          ) : null}
        </>
      )}
    </>
  )
}

/** Chats as the Claude app lists them: a mark, the title on one line, and a dot when one wants you. */
export function MobileHomeChatList(props: {
  rows: readonly AgentListRow[]
  onOpen: (row: AgentListRow) => void
}) {
  return (
    <View>
      {props.rows.map((row) => (
        <ChatRow key={row.key} row={row} onOpen={props.onOpen} />
      ))}
    </View>
  )
}

function ChatRow(props: { row: AgentListRow; onOpen: (row: AgentListRow) => void }) {
  const t = useMobileTranslation()
  const list = useThemedStyles(menuListStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const { row } = props
  const waits = !row.offline && rowNeedsYou(row)
  const unread = !row.offline && !waits && row.unread === true
  // One whole sentence per state, so each language orders it its own way.
  const label = row.offline
    ? t('home.menu.chatOfflineLabel', '{{title}}, offline', { title: row.title })
    : waits
      ? t('home.menu.chatNeedsYouLabel', '{{title}}, needs you', { title: row.title })
      : unread
        ? t('home.menu.chatUnreadLabel', '{{title}}, unread', { title: row.title })
        : row.title
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      // An offline chat still opens: its screen shows its computer reconnecting.
      onPress={() => props.onOpen(row)}
      style={({ pressed }) => [list.row, pressed && list.rowPressed]}
    >
      <View style={[list.mark, row.offline && styles.offline]}>
        {row.entry.bot ? (
          <MobileBotAvatar avatar={mobileBotAvatarSource(row.entry.bot)} size={20} />
        ) : (
          <MobileAgentIcon agentId={row.entry.agent.agentType ?? 'blank'} size={18} />
        )}
      </View>
      <Text style={[list.title, row.offline && styles.offline]} numberOfLines={1}>
        {row.title}
      </Text>
      {row.offline ? (
        <Text style={list.aside}>{t('home.menu.offline', 'Offline')}</Text>
      ) : waits ? (
        <View style={[list.dot, styles.dotNeedsYou]} />
      ) : unread ? (
        <View style={[list.dot, styles.dotUnread]} />
      ) : null}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  empty: { ...type.footnote, color: colors.textMuted, paddingHorizontal: spacing.lg },
  offline: { opacity: 0.55 },
  dotNeedsYou: { backgroundColor: colors.agentQuestion },
  dotUnread: { backgroundColor: colors.accentBlue },
  viewAll: { alignSelf: 'flex-start', paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  viewAllText: { ...type.button, color: colors.accentBlue }
}))
