import { ArrowUpRight, CloudOff, FileText, RefreshCw, type LucideIcon } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated as ScrollAnimated, Linking, RefreshControl, View } from 'react-native'
import { ListGroup, ListRow, SectionHeader } from '../../../components/list/ListGroup'
import { MobileStateView } from '../../../components/feedback/MobileStateView'
import type { HostProfile } from '../../../host-catalog/host-profile'
import { useHostDisplay } from '../../../host-descriptors/use-host-display'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../../layout/responsive-layout'
import { spacing } from '../../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../../theme/themed-styles'
import { useMobileColors } from '../../../theme/use-mobile-color-scheme'
import type { RpcClient } from '../../../transport/rpc/rpc-client-contract'
import { formatTimeAgo } from '../../../worktree/agent-lineage/agent-row-display'
import { MobileHomeSectionHeading } from '../../MobileHomeSectionHeading'
import { MobileHomePageEmpty } from '../../pages/MobileHomePageEmpty'
import {
  MobileHomePageHeader,
  MobileHomePageTitle,
  useMobileHomePageTitle
} from '../../pages/MobileHomePageHeader'
import type { MobileHomeData } from '../../use-mobile-home-data'
import { MobileHomeChatArtifactsGroup } from './MobileHomeChatArtifactsGroup'
import { readMobileArtifacts, type MobileArtifactsPage } from './mobile-artifacts-read'

type HostArtifacts =
  | { kind: 'loading' }
  | Exclude<MobileArtifactsPage, { kind: 'listed' }>
  | (Extract<MobileArtifactsPage, { kind: 'listed' }> & {
      /** A next page is being read. */
      more?: 'loading' | 'failed'
    })

/** The artifacts each connected computer published to Orca Cloud; one opens at its share link. */
export function MobileHomeArtifactsPage(props: {
  data: MobileHomeData
  bottomInset: number
  /** Absent beside the menu, where a page has nothing to go back to. */
  onBack?: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { connectedHosts, allClients } = props.data
  const [byHost, setByHost] = useState<Readonly<Record<string, HostArtifacts>>>({})
  const [refreshing, setRefreshing] = useState(false)
  // Each first-page read gets a number, so a next page read for an older list is dropped.
  const generation = useRef<Record<string, number>>({})
  const tabTitle = useMobileHomePageTitle({ refreshable: true })
  const title = t('home.menu.artifacts', 'Artifacts')
  const clientOf = useCallback(
    (hostId: string): RpcClient | null =>
      allClients.find((entry) => entry.hostId === hostId)?.client ?? null,
    [allClients]
  )

  const load = useCallback(
    async (hostIds: readonly string[]) => {
      await Promise.all(
        hostIds.map(async (hostId) => {
          const client = clientOf(hostId)
          if (!client) {
            return
          }
          const read = (generation.current[hostId] ?? 0) + 1
          generation.current[hostId] = read
          setByHost((current) => ({ ...current, [hostId]: { kind: 'loading' } }))
          const page = await readMobileArtifacts(client)
          if (generation.current[hostId] === read) {
            setByHost((current) => ({ ...current, [hostId]: page }))
          }
        })
      )
    },
    [clientOf]
  )

  // Each computer that connects is read once; pull to refresh reads them all again.
  const unread = connectedHosts
    .filter((host) => byHost[host.id] === undefined)
    .map((host) => host.id)
  const unreadKey = unread.join(',')
  useEffect(() => {
    if (unreadKey !== '') {
      void load(unreadKey.split(','))
    }
  }, [load, unreadKey])

  const showMore = async (hostId: string, cursor: string) => {
    const client = clientOf(hostId)
    const held = byHost[hostId]
    if (!client || held?.kind !== 'listed' || held.more === 'loading') {
      return
    }
    const read = generation.current[hostId]
    setByHost((current) => ({ ...current, [hostId]: { ...held, more: 'loading' } }))
    const next = await readMobileArtifacts(client, cursor)
    if (generation.current[hostId] !== read) {
      return
    }
    setByHost((current) => {
      const now = current[hostId]
      if (now?.kind !== 'listed') {
        return current
      }
      if (next.kind !== 'listed') {
        return { ...current, [hostId]: { ...now, more: 'failed' } }
      }
      const seen = new Set(now.artifacts.map((artifact) => artifact.slug))
      return {
        ...current,
        [hostId]: {
          kind: 'listed',
          chatArtifacts: now.chatArtifacts,
          artifacts: [...now.artifacts, ...next.artifacts.filter((a) => !seen.has(a.slug))],
          ...(next.nextCursor ? { nextCursor: next.nextCursor } : {})
        }
      }
    })
  }

  const refresh = () => {
    setRefreshing(true)
    void load(connectedHosts.map((host) => host.id)).finally(() => setRefreshing(false))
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
          {connectedHosts.length === 0 ? (
            <MobileHomePageEmpty
              icon={FileText}
              title={t('home.artifacts.noComputerTitle', 'No computer connected')}
              message={t(
                'home.artifacts.noComputerBody',
                'Artifacts a computer published show here once it connects.'
              )}
            />
          ) : (
            connectedHosts.map((host, index) => (
              <HostArtifactsSection
                key={host.id}
                host={host}
                state={byHost[host.id] ?? { kind: 'loading' }}
                named={connectedHosts.length > 1}
                first={index === 0}
                onRetry={() => void load([host.id])}
                onShowMore={(cursor) => void showMore(host.id, cursor)}
              />
            ))
          )}
        </View>
      </ScrollAnimated.ScrollView>
    </>
  )
}

function HostArtifactsSection(props: {
  host: HostProfile
  state: HostArtifacts
  /** More than one computer lists here, so each section names its own. */
  named: boolean
  first: boolean
  onRetry: () => void
  onShowMore: (cursor: string) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const hostName = useHostDisplay(props.host).title
  const [now] = useState(Date.now)
  const { state } = props
  const heading = props.named ? (
    <MobileHomeSectionHeading
      title={hostName}
      count={
        state.kind === 'loading'
          ? undefined
          : (state.kind === 'listed' ? state.artifacts.length : 0) + state.chatArtifacts.length
      }
      first={props.first}
    />
  ) : null
  if (state.kind === 'loading') {
    return (
      <>
        {heading}
        <MobileStateView loading title={t('home.artifacts.loading', 'Loading artifacts…')} />
      </>
    )
  }
  const chatGroup =
    state.chatArtifacts.length > 0 ? (
      <MobileHomeChatArtifactsGroup hostId={props.host.id} artifacts={state.chatArtifacts} />
    ) : null
  if (state.kind !== 'listed') {
    const unavailable: { icon: LucideIcon; title: string; message: string } =
      state.kind === 'signed-out'
        ? {
            icon: CloudOff,
            title: t('home.artifacts.signedOutTitle', 'Not signed in to Orca Cloud'),
            message: t(
              'home.artifacts.signedOut',
              'Sign in to Orca on {{host}} to see the artifacts it published.',
              { host: hostName }
            )
          }
        : state.kind === 'update-needed'
          ? {
              icon: RefreshCw,
              title: t('home.artifacts.updateNeededTitle', 'Update Orca'),
              message: t(
                'home.artifacts.updateNeeded',
                'Update Orca on {{host}} to list its artifacts here.',
                { host: hostName }
              )
            }
          : state.kind === 'unconfigured'
            ? {
                icon: CloudOff,
                title: t('home.artifacts.unconfiguredTitle', 'Artifacts aren’t set up'),
                message: state.message
              }
            : {
                icon: CloudOff,
                title: t('home.artifacts.failedTitle', 'Couldn’t load artifacts'),
                message: t('home.artifacts.failed', 'Couldn’t load the artifacts on {{host}}.', {
                  host: hostName
                })
              }
    return (
      <>
        {heading}
        <MobileStateView
          icon={unavailable.icon}
          title={unavailable.title}
          message={unavailable.message}
          action={
            state.kind === 'failed'
              ? { label: t('home.artifacts.tryAgain', 'Try again'), onPress: props.onRetry }
              : null
          }
        />
        {chatGroup}
      </>
    )
  }
  if (state.artifacts.length === 0 && chatGroup) {
    return (
      <>
        {heading}
        {chatGroup}
      </>
    )
  }
  if (state.artifacts.length === 0) {
    return (
      <>
        {heading}
        <MobileHomePageEmpty
          icon={FileText}
          title={t('home.artifacts.emptyTitle', 'No artifacts yet')}
          message={t(
            'home.artifacts.emptyBody',
            'Pages the chats on {{host}} publish to claude.ai, and pages {{host}} shares to Orca Cloud, show here.',
            { host: hostName }
          )}
        />
      </>
    )
  }
  const { nextCursor, more } = state
  return (
    <>
      {heading}
      {chatGroup ? (
        <SectionHeader title={t('home.artifacts.fromOrcaCloud', 'Shared to Orca Cloud')} />
      ) : null}
      <ListGroup style={props.named || chatGroup ? undefined : styles.firstGroup}>
        {[
          ...state.artifacts.map((artifact) => (
            <ListRow
              key={artifact.slug}
              title={artifact.title}
              emphasis="content"
              subtitle={
                artifact.updatedAt <= 0
                  ? undefined
                  : now - artifact.updatedAt < 60_000
                    ? t('home.artifacts.updatedJustNow', 'Updated just now')
                    : t('home.artifacts.updatedAgo', 'Updated {{ago}} ago', {
                        ago: formatTimeAgo(artifact.updatedAt, now, t)
                      })
              }
              accessory={<ArrowUpRight size={15} color={colors.textMuted} strokeWidth={2.2} />}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(artifact.shareUrl)}
            />
          )),
          ...(nextCursor
            ? [
                <ListRow
                  key="more"
                  title={
                    more === 'failed'
                      ? t('home.artifacts.showMoreFailed', 'Couldn’t load more. Try again')
                      : t('home.artifacts.showMore', 'Show more')
                  }
                  accent
                  busy={more === 'loading'}
                  onPress={() => props.onShowMore(nextCursor)}
                />
              ]
            : [])
        ]}
      </ListGroup>
      {chatGroup}
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  content: { paddingHorizontal: spacing.lg },
  firstGroup: { marginTop: spacing.sm }
}))
