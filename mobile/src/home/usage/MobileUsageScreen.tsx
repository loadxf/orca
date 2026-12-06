import { useCallback } from 'react'
import { useRouter } from 'expo-router'
import { useQueries, type QueryObserverResult } from '@tanstack/react-query'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { accountsSnapshotOptions } from '../../accounts/accounts-snapshot-stream'
import type { AccountsSnapshot } from '../../accounts/accounts-snapshot'
import { useOpenMobileAccounts } from '../../accounts/use-open-mobile-accounts'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { MobileHomeUsageView } from '../pages/MobileHomeUsageView'
import { useKeepHomeReading } from '../menu/home-menu-bridge'
import { useHomeUsageFacts } from './home-usage-facts'

/** Settings › Usage: Home's usage view as its own screen, over the Home that keeps each computer's usage stream. */
export function MobileUsageScreen() {
  const styles = useThemedStyles(stylesSheet)
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const openMobileAccounts = useOpenMobileAccounts()
  const facts = useHomeUsageFacts()
  // Home under Settings keeps its totals read while they show here.
  useKeepHomeReading()
  const { hosts, hostStates, hostLastConnected } = facts
  // As Home reads it: only a snapshot from this connection shows, never a stored or disconnected one.
  const combine = useCallback(
    (results: QueryObserverResult<AccountsSnapshot | null>[]): Record<string, AccountsSnapshot> => {
      const byHost: Record<string, AccountsSnapshot> = {}
      hosts.forEach((host, at) => {
        const result = results[at]
        const connectedAt = hostLastConnected[host.id]
        if (
          result?.data &&
          hostStates[host.id] === 'connected' &&
          connectedAt != null &&
          result.dataUpdatedAt >= connectedAt
        ) {
          byHost[host.id] = result.data
        }
      })
      return byHost
    },
    [hosts, hostStates, hostLastConnected]
  )
  const accountsByHost = useQueries({
    queries: hosts.map((host) => accountsSnapshotOptions(host.id)),
    combine
  })
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <MobileHomeUsageView
        hosts={hosts}
        connectedHosts={facts.connectedHosts}
        hostStates={hostStates}
        accountsByHost={accountsByHost}
        stats={facts.stats}
        bottomInset={insets.bottom}
        onOpenAccounts={openMobileAccounts}
        onBack={() => router.back()}
      />
    </SafeAreaView>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  container: { flex: 1, backgroundColor: colors.groupedPage }
}))
