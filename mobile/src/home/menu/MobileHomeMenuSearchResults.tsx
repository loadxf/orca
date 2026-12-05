import { useMemo } from 'react'
import { View } from 'react-native'
import type { AgentListRow } from '../../agents/agent-list-rows'
import { MobileAgentListRows, type AgentListRowHandlers } from '../../agents/MobileAgentListRows'
import { MobileNoMatchState } from '../../components/feedback/MobileStateView'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../theme/themed-styles'
import type { HomeBotRow } from '../bots/home-bot-rows'
import { MobileHomeBotRows } from '../bots/MobileHomeBotRow'
import { homeListStylesSheet } from '../home-list-styles'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'
import { DEFAULT_HOME_BOTS_FILTER, filterHomeBotRows } from '../pages/MobileHomeBotsBottomBar'
import type { MobileHomeData } from '../use-mobile-home-data'
import { recentChatRows } from './recent-chats'

/** What the menu's search finds: bots by name or computer, then open chats by their title, workspace or project. */
export function MobileHomeMenuSearchResults(props: {
  query: string
  data: MobileHomeData
  handlers: AgentListRowHandlers
  onOpenBot: (row: HomeBotRow) => void
  onClear: () => void
}) {
  const t = useMobileTranslation()
  const list = useThemedStyles(homeListStylesSheet)
  const { query, data } = props
  const bots = useMemo(
    () => filterHomeBotRows(data.bots.rows, query, DEFAULT_HOME_BOTS_FILTER),
    [data.bots.rows, query]
  )
  const chats: AgentListRow[] = useMemo(
    () => recentChatRows(data.agentList, query),
    [data.agentList, query]
  )
  if (bots.length === 0 && chats.length === 0) {
    return (
      <MobileNoMatchState
        message={t('home.menu.noMatches', 'No bots or chats match “{{query}}”', {
          query: query.trim()
        })}
        onClear={props.onClear}
        clearLabel={t('home.menu.clearSearch', 'Clear search')}
      />
    )
  }
  return (
    <>
      {bots.length > 0 ? (
        <>
          <MobileHomeSectionHeading
            title={t('home.menu.bots', 'Bots')}
            count={bots.length}
            first={false}
          />
          <View style={list.group}>
            <MobileHomeBotRows rows={bots} grouped onOpen={props.onOpenBot} />
          </View>
        </>
      ) : null}
      {chats.length > 0 ? (
        <>
          <MobileHomeSectionHeading
            title={t('home.menu.chats', 'Chats')}
            count={chats.length}
            first={false}
          />
          <View style={list.group}>
            <MobileAgentListRows
              rows={chats}
              footer="workspace"
              nameDesktop={data.sortedHosts.length > 1}
              hosts={data.sortedHosts}
              now={data.agentList.now}
              handlers={props.handlers}
            />
          </View>
        </>
      ) : null}
    </>
  )
}
