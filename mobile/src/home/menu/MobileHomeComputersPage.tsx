import { useState } from 'react'
import { Animated as ScrollAnimated, RefreshControl, View } from 'react-native'
import type { HostCatalogEntry } from '../../host-catalog/host-profile'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { MobileHomeHostList } from '../MobileHomeHostList'
import { MobileHomeTasksSection } from '../MobileHomeTasksSection'
import {
  MobileHomePageHeader,
  MobileHomePageTitle,
  useMobileHomePageTitle
} from '../pages/MobileHomePageHeader'
import type { MobileHomeData } from '../use-mobile-home-data'

/** The paired computers, each opening its projects and workspaces, then Pair and each computer's Tasks. */
export function MobileHomeComputersPage(props: {
  data: MobileHomeData
  bottomInset: number
  onOpenHost: (host: HostCatalogEntry) => void
  onOpenHostActions: (host: HostCatalogEntry) => void
  onPairDesktop: () => void
  onOpenTasks: (hostId: string) => void
  /** Absent beside the menu, where a page has nothing to go back to. */
  onBack?: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const [refreshing, setRefreshing] = useState(false)
  const tabTitle = useMobileHomePageTitle({ refreshable: true })
  const title = t('home.menu.computers', 'Computers')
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
          <MobileHomeHostList
            autoConnectHostIds={data.autoConnectHostIds}
            first
            heading={false}
            hostAttempts={data.hostAttempts}
            hostLastConnected={data.hostLastConnected}
            hostConnections={data.hostConnections}
            hosts={data.sortedHostCatalog}
            hostStates={data.hostStates}
            needsYouByHost={data.needsYouByHost}
            worktreeInfo={data.worktreeInfo}
            onOpen={props.onOpenHost}
            onOpenActions={props.onOpenHostActions}
            onPairDesktop={props.onPairDesktop}
          />
          <MobileHomeTasksSection connectedHosts={data.connectedHosts} onOpen={props.onOpenTasks} />
        </View>
      </ScrollAnimated.ScrollView>
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  content: { paddingHorizontal: spacing.lg }
}))
