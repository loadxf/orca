import { BellDot } from 'lucide-react-native'
import { mobileBotAvatarSource } from '../../bots/host-bot-row-facts'
import { MobileBotItemRow } from '../../bots/items/MobileBotItemRow'
import { useNow } from '../../hooks/use-now'
import { useMemo } from 'react'
import { Animated as ScrollAnimated, View } from 'react-native'
import { ListGroup, LIST_LEADING_INSET } from '../../components/list/ListGroup'
import { MobileAgentListRows, type AgentListRowHandlers } from '../../agents/MobileAgentListRows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { HomeBotRow } from '../bots/home-bot-rows'
import { MobileHomeBotRows } from '../bots/MobileHomeBotRow'
import { useHomeBotOptions } from '../bots/use-home-bot-options'
import { homeListStylesSheet } from '../home-list-styles'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'
import { MobileHomePageEmpty } from '../pages/MobileHomePageEmpty'
import {
  MobileHomePageHeader,
  MobileHomePageTitle,
  useMobileHomePageTitle
} from '../pages/MobileHomePageHeader'
import type { MobileHomeData } from '../use-mobile-home-data'
import { needsMeChats } from './needs-me'
import { useNeedsMeItems } from './use-needs-me-items'

/** Everything waiting on the owner: each item a bot set to Needs you, bots with other asks or requests,
 *  then chats outside the bots that wait. */
export function MobileHomeNeedsMePage(props: {
  data: MobileHomeData
  handlers: AgentListRowHandlers
  bottomInset: number
  onOpenBot: (row: HomeBotRow) => void
  /** Opens the bot's Items on that item's card. */
  onOpenItem: (row: Extract<HomeBotRow, { kind: 'bot' }>, uid: string) => void
  /** Absent beside the menu, where a page has nothing to go back to. */
  onBack?: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const list = useThemedStyles(homeListStylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const tabTitle = useMobileHomePageTitle()
  const title = t('home.menu.needsMe', 'Needs me')
  // The page holds the options, so a bot leaving the list doesn't drop them mid-pick.
  const options = useHomeBotOptions()
  const now = useNow(60_000)
  const needsMe = useNeedsMeItems(data, true)
  // A bot whose only waits are the items listed below shows through them, not as a row of its own.
  const bots = useMemo(() => {
    const listed = new Set(needsMe.items.map((entry) => entry.row.key))
    return data.bots.rows.filter(
      (row) =>
        row.needsYou > (row.kind === 'bot' && listed.has(row.key) ? (row.itemsNeedingYou ?? 0) : 0)
    )
  }, [data.bots.rows, needsMe.items])
  const items = needsMe.items
  // A bot's own chats and its workers wait under its row.
  const { agentsNeedingYou, bots: botRows, worktreeInfo } = data
  const chats = useMemo(
    () => needsMeChats({ agentsNeedingYou, bots: botRows, worktreeInfo }),
    [agentsNeedingYou, botRows, worktreeInfo]
  )
  return (
    <>
      <MobileHomePageHeader title={title} tabTitle={tabTitle} onBack={props.onBack} />
      <ScrollAnimated.ScrollView
        {...tabTitle.scrollProps}
        contentContainerStyle={[
          { paddingBottom: props.bottomInset + spacing.xl },
          isWideLayout && { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }
        ]}
      >
        <MobileHomePageTitle title={title} tabTitle={tabTitle} />
        <View style={styles.content}>
          {items.length === 0 && bots.length === 0 && chats.length === 0 ? (
            <MobileHomePageEmpty
              icon={BellDot}
              title={t('home.needsMe.emptyTitle', 'Nothing needs you')}
              message={t(
                'home.needsMe.emptyBody',
                'When a bot asks something or a chat waits on you, it shows here.'
              )}
            />
          ) : null}
          {items.length > 0 ? (
            <>
              <MobileHomeSectionHeading
                title={t('bots.items.tab', 'Items')}
                count={items.length}
                first
              />
              <ListGroup separatorInset={LIST_LEADING_INSET}>
                {items.map(({ row, item }) => (
                  <MobileBotItemRow
                    key={`${row.key}\n${item.uid}`}
                    item={item}
                    stale={false}
                    unseen={false}
                    checked={null}
                    now={now}
                    disabled={false}
                    owner={{ name: row.bot.name, avatar: mobileBotAvatarSource(row.bot) }}
                    onPress={() => props.onOpenItem(row, item.uid)}
                    onLongPress={() => options.open(row)}
                  />
                ))}
              </ListGroup>
            </>
          ) : null}
          {bots.length > 0 ? (
            <>
              <MobileHomeSectionHeading
                title={t('home.menu.bots', 'Bots')}
                count={bots.length}
                first={items.length === 0}
              />
              <View style={list.group}>
                <MobileHomeBotRows
                  rows={bots}
                  grouped
                  onOpen={props.onOpenBot}
                  onOptions={options.open}
                />
              </View>
            </>
          ) : null}
          {chats.length > 0 ? (
            <>
              <MobileHomeSectionHeading
                title={t('home.menu.chats', 'Chats')}
                count={chats.length}
                first={items.length === 0 && bots.length === 0}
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
        </View>
      </ScrollAnimated.ScrollView>
      {options.sheet}
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  content: { paddingHorizontal: spacing.lg }
}))
