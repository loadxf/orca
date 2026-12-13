import { Pressable, Text, View } from 'react-native'
import { agentListRowCondition, type AgentListRow } from '../../agents/agent-list-rows'
import { MobileListedBotAvatar } from '../../bots/MobileBotAvatar'
import { hostBotsKey } from '../../bots/host-bots-read'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import {
  MobileChatConditionBadge,
  mobileChatConditionLabel
} from '../../fork-bots/MobileChatConditionBadge'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { pressedStyle, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { MENU_BOT_FACE, menuListStylesSheet } from './menu-list-styles'

export const RECENT_CHATS_SHOWN = 10

/** The menu's Recents: the latest chats on every computer, and View all under them. */
export function MobileHomeRecentChats(props: {
  rows: readonly AgentListRow[]
  onOpen: (row: AgentListRow) => void
  /** A long press's chat options; absent where none can show. */
  onLongPress?: (row: AgentListRow) => void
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
          <MobileHomeChatList rows={shown} onOpen={props.onOpen} onLongPress={props.onLongPress} />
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

/** Chats as the Claude app lists them: a mark, the title on one line, and its status icon. */
export function MobileHomeChatList(props: {
  rows: readonly AgentListRow[]
  onOpen: (row: AgentListRow) => void
  onLongPress?: (row: AgentListRow) => void
}) {
  return (
    <View>
      {props.rows.map((row) => (
        <ChatRow key={row.key} row={row} onOpen={props.onOpen} onLongPress={props.onLongPress} />
      ))}
    </View>
  )
}

function ChatRow(props: {
  row: AgentListRow
  onOpen: (row: AgentListRow) => void
  onLongPress?: (row: AgentListRow) => void
}) {
  const t = useMobileTranslation()
  const list = useThemedStyles(menuListStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const { row, onLongPress } = props
  // As the Agents list reads it: a chat whose workers still run is working, not done.
  const condition = row.offline ? null : agentListRowCondition(row)
  const waits = condition === 'needs-you'
  const unread = !row.offline && !waits && row.unread === true
  // One whole sentence per state, so each language orders it its own way.
  const sentence = row.offline
    ? t('home.menu.chatOfflineLabel', '{{title}}, offline', { title: row.title })
    : waits
      ? t('home.menu.chatNeedsYouLabel', '{{title}}, needs you', { title: row.title })
      : unread
        ? t('home.menu.chatUnreadLabel', '{{title}}, unread', { title: row.title })
        : row.title
  const label =
    condition && !waits ? `${sentence}, ${mobileChatConditionLabel(t, condition)}` : sentence
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      // An offline chat still opens: its screen shows its computer reconnecting.
      onPress={() => props.onOpen(row)}
      onLongPress={onLongPress ? () => onLongPress(row) : undefined}
      delayLongPress={400}
      accessibilityActions={
        onLongPress
          ? [
              {
                name: 'longpress',
                label: t('agents.list.actions', 'Actions for {{title}}', { title: row.title })
              }
            ]
          : undefined
      }
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'longpress') {
          onLongPress?.(row)
        }
      }}
      style={({ pressed }) => [list.row, pressed && list.rowPressed]}
    >
      <View style={[list.mark, row.offline && styles.offline]}>
        {row.entry.bot ? (
          <MobileListedBotAvatar
            hostKey={hostBotsKey(row.hostId, row.entry.executionHost)}
            bot={row.entry.bot}
            size={MENU_BOT_FACE}
          />
        ) : (
          <MobileAgentIcon agentId={row.entry.agent.agentType ?? 'blank'} size={18} />
        )}
      </View>
      <Text style={[list.title, row.offline && styles.offline]} numberOfLines={1}>
        {row.title}
      </Text>
      {row.offline ? (
        <Text style={list.aside}>{t('home.menu.offline', 'Offline')}</Text>
      ) : (
        <>
          <MobileChatConditionBadge condition={condition} />
          {unread ? <View style={[list.dot, styles.dotUnread]} /> : null}
        </>
      )}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  empty: { ...type.footnote, color: colors.textMuted, paddingHorizontal: spacing.lg },
  offline: { opacity: 0.55 },
  dotUnread: { backgroundColor: colors.accentBlue },
  viewAll: { alignSelf: 'flex-start', paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  viewAllText: { ...type.button, color: colors.accentBlue }
}))
