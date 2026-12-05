import { Pressable, Text, View } from 'react-native'
import { rowNeedsYou, type AgentListRow } from '../../agents/agent-list-rows'
import { mobileBotAvatarSource } from '../../bots/host-bot-row-facts'
import { MobileBotAvatar } from '../../bots/MobileBotAvatar'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'

export const RECENT_CHATS_SHOWN = 10

/** The menu's Recents: the latest chats on every computer, and View all under them. */
export function MobileHomeRecentChats(props: {
  rows: readonly AgentListRow[]
  onOpen: (row: AgentListRow) => void
  onViewAll: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const shown = props.rows.slice(0, RECENT_CHATS_SHOWN)
  return (
    <>
      <Text style={styles.heading} accessibilityRole="header">
        {t('home.menu.recent', 'Recents')}
      </Text>
      {shown.length === 0 ? (
        <Text style={styles.empty}>{t('home.menu.noChats', 'No open chats yet.')}</Text>
      ) : (
        <>
          <MobileHomeChatList rows={shown} onOpen={props.onOpen} />
          <Pressable
            accessibilityRole="link"
            onPress={props.onViewAll}
            hitSlop={{ top: 8, bottom: 8 }}
            style={({ pressed }) => [styles.viewAll, pressed && pressedStyle]}
          >
            <Text style={styles.viewAllText}>{t('home.menu.viewAll', 'View all')}</Text>
          </Pressable>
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
  const styles = useThemedStyles(stylesSheet)
  const { row } = props
  const waits = rowNeedsYou(row)
  const unread = !waits && row.unread === true
  const state = waits
    ? t('home.menu.chatNeedsYou', 'needs you')
    : unread
      ? t('home.menu.chatUnread', 'unread')
      : null
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={state ? `${row.title}, ${state}` : row.title}
      accessibilityState={{ disabled: row.offline }}
      onPress={() => props.onOpen(row)}
      style={({ pressed }) => [
        styles.row,
        row.offline && styles.rowOffline,
        pressed && styles.rowPressed
      ]}
    >
      <View style={styles.mark}>
        {row.entry.bot ? (
          <MobileBotAvatar avatar={mobileBotAvatarSource(row.entry.bot)} size={20} />
        ) : (
          <MobileAgentIcon agentId={row.entry.agent.agentType ?? 'blank'} size={18} />
        )}
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {row.title}
      </Text>
      {waits ? <View style={[styles.dot, styles.dotNeedsYou]} /> : null}
      {unread ? <View style={[styles.dot, styles.dotUnread]} /> : null}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  heading: {
    ...type.body,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.xs
  },
  empty: { ...type.footnote, color: colors.textMuted, paddingHorizontal: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control
  },
  rowOffline: { opacity: 0.45 },
  rowPressed: { backgroundColor: colors.translucentFill },
  mark: { width: 22, alignItems: 'center' },
  title: { ...type.body, flex: 1, color: colors.textPrimary },
  dot: { width: 9, height: 9, borderRadius: radii.pill },
  dotNeedsYou: { backgroundColor: colors.agentQuestion },
  dotUnread: { backgroundColor: colors.accentBlue },
  viewAll: { alignSelf: 'flex-start', paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  viewAllText: { ...type.button, color: colors.accentBlue }
}))
