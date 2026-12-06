import { Users } from 'lucide-react-native'
import { useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import type { AgentListRow } from '../../agents/agent-list-rows'
import { mobileBotAvatarSource } from '../../bots/host-bot-row-facts'
import { MobileBotAvatar } from '../../bots/MobileBotAvatar'
import { MobileNoMatchState } from '../../components/feedback/MobileStateView'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { HomeBotRow } from '../bots/home-bot-rows'
import { useHomeBotOptions } from '../bots/use-home-bot-options'
import { longPressAccessibility } from '../../components/list/long-press-accessibility'
import { DEFAULT_HOME_BOTS_FILTER, filterHomeBotRows } from '../pages/MobileHomeBotsBottomBar'
import type { MobileHomeData } from '../use-mobile-home-data'
import { MobileHomeChatList } from './MobileHomeRecentChats'
import { menuListStylesSheet } from './menu-list-styles'
import { recentChatRows } from './recent-chats'

/** What the menu's search finds: bots by name or computer, then open chats by their title, workspace or project. */
export function MobileHomeMenuSearchResults(props: {
  query: string
  data: MobileHomeData
  onOpenChat: (row: AgentListRow) => void
  onChatOptions?: (row: AgentListRow) => void
  onOpenBot: (row: HomeBotRow) => void
  /** A bot's long press opens its options. */
  botOptions: boolean
  onClear: () => void
}) {
  const t = useMobileTranslation()
  const list = useThemedStyles(menuListStylesSheet)
  // Above the lists, so the sheet stays while a search's matches change under it.
  const options = useHomeBotOptions()
  const { query, data } = props
  const bots = useMemo(
    () => filterHomeBotRows(data.bots.rows, query, DEFAULT_HOME_BOTS_FILTER),
    [data.bots.rows, query]
  )
  const chats = useMemo(() => recentChatRows(data.agentList, query), [data.agentList, query])
  // One return, the sheet first, so it stays mounted while the matches change under it.
  return (
    <>
      {options.sheet}
      {bots.length === 0 && chats.length === 0 ? (
        <MobileNoMatchState
          message={t('home.menu.noMatches', 'No bots or chats match “{{query}}”', {
            query: query.trim()
          })}
          onClear={props.onClear}
          clearLabel={t('home.menu.clearSearch', 'Clear search')}
        />
      ) : null}
      {bots.length > 0 ? (
        <>
          <Text style={list.heading} accessibilityRole="header">
            {t('home.menu.bots', 'Bots')}
          </Text>
          {bots.map((row) => (
            <BotResult
              key={row.key}
              row={row}
              onOpen={props.onOpenBot}
              onOptions={props.botOptions && row.kind === 'bot' ? options.open : undefined}
            />
          ))}
        </>
      ) : null}
      {chats.length > 0 ? (
        <>
          <Text style={list.heading} accessibilityRole="header">
            {t('home.menu.chats', 'Chats')}
          </Text>
          <MobileHomeChatList
            rows={chats}
            onOpen={props.onOpenChat}
            onLongPress={props.onChatOptions}
          />
        </>
      ) : null}
    </>
  )
}

function BotResult(props: {
  row: HomeBotRow
  onOpen: (row: HomeBotRow) => void
  onOptions?: (row: HomeBotRow) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const list = useThemedStyles(menuListStylesSheet)
  const { row } = props
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('home.menu.botOnComputerLabel', '{{bot}} on {{computer}}', {
        bot: row.title,
        computer: row.hostLabel
      })}
      onPress={() => props.onOpen(row)}
      onLongPress={props.onOptions ? () => props.onOptions?.(row) : undefined}
      delayLongPress={400}
      {...longPressAccessibility(
        props.onOptions ? () => props.onOptions?.(row) : undefined,
        t('bots.options.show', 'Options')
      )}
      style={({ pressed }) => [list.row, pressed && list.rowPressed]}
    >
      <View style={list.mark}>
        {row.kind === 'bot' ? (
          <MobileBotAvatar avatar={mobileBotAvatarSource(row.bot)} size={20} />
        ) : (
          <Users size={18} color={colors.textSecondary} />
        )}
      </View>
      <Text style={list.title} numberOfLines={1}>
        {row.title}
      </Text>
      <Text style={list.aside} numberOfLines={1}>
        {row.hostLabel}
      </Text>
    </Pressable>
  )
}
