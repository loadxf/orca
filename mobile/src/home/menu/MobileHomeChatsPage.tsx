import { MessagesSquare } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Animated as ScrollAnimated, RefreshControl, View } from 'react-native'
import { MobileAgentListRows, type AgentListRowHandlers } from '../../agents/MobileAgentListRows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { homeListStylesSheet } from '../home-list-styles'
import { MobileHomePageEmpty } from '../pages/MobileHomePageEmpty'
import {
  MobileHomePageHeader,
  MobileHomePageTitle,
  useMobileHomePageTitle
} from '../pages/MobileHomePageHeader'
import type { MobileHomeData } from '../use-mobile-home-data'
import { recentChatRows } from './recent-chats'

/** Recent's View all: every open chat on every computer, the latest first. */
export function MobileHomeChatsPage(props: {
  data: MobileHomeData
  handlers: AgentListRowHandlers
  bottomInset: number
  onBack: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const list = useThemedStyles(homeListStylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const [refreshing, setRefreshing] = useState(false)
  const tabTitle = useMobileHomePageTitle({ refreshable: true })
  const title = t('home.menu.allChats', 'All chats')
  const rows = useMemo(() => recentChatRows(data.agentList), [data.agentList])
  const refresh = () => {
    setRefreshing(true)
    void data.refreshAgents().finally(() => setRefreshing(false))
  }
  return (
    <>
      <MobileHomePageHeader title={title} tabTitle={tabTitle} onBack={props.onBack} />
      <ScrollAnimated.ScrollView
        {...tabTitle.scrollProps}
        contentContainerStyle={[
          { paddingBottom: props.bottomInset + spacing.xl },
          isWideLayout && { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.textSecondary}
            colors={[colors.textSecondary]}
          />
        }
      >
        <MobileHomePageTitle title={title} tabTitle={tabTitle} />
        <View style={styles.content}>
          {rows.length === 0 ? (
            <MobileHomePageEmpty
              icon={MessagesSquare}
              title={t('home.chats.emptyTitle', 'No open chats')}
              message={t(
                'home.chats.emptyBody',
                'Chats open on your computers show here, the latest first.'
              )}
            />
          ) : (
            <View style={[list.group, styles.group]}>
              <MobileAgentListRows
                rows={rows}
                footer="workspace"
                nameDesktop={data.sortedHosts.length > 1}
                hosts={data.sortedHosts}
                now={data.agentList.now}
                handlers={props.handlers}
              />
            </View>
          )}
        </View>
      </ScrollAnimated.ScrollView>
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  content: { paddingHorizontal: spacing.lg },
  group: { marginTop: spacing.sm }
}))
