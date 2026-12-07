import { CheckCheck, Ellipsis, SquareTerminal, Trash2, WifiOff } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Animated as ScrollAnimated, RefreshControl, View, type HostInstance } from 'react-native'
import {
  agentListRowsIn,
  buildAgentList,
  type AgentListSection
} from '../../agents/agent-list-model'
import type { AgentListRow } from '../../agents/agent-list-rows'
import {
  DEFAULT_PROJECT_LIST_VIEW,
  loadProjectListView,
  saveProjectListView
} from '../../agents/agent-list-preferences'
import { MobileAgentListRows, type AgentListRowHandlers } from '../../agents/MobileAgentListRows'
import type { ActionSheetAction } from '../../components/sheets/ActionSheetModal'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { FoldAllButton } from '../../components/list/FoldAllButton'
import { SectionIconButton } from '../../components/list/SectionIconButton'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { hostPickerOptions } from '../../host-catalog/selection/use-connected-host-picker'
import { PullDownMenu } from '../../components/nav-bar/PullDownMenu'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { useSerializedStoredState } from '../../storage/use-serialized-stored-state'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useHostDisplay } from '../../host-descriptors/use-host-display'
import { formatTimeAgo } from '../../worktree/agent-lineage/agent-row-display'
import { homeListStylesSheet } from '../home-list-styles'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'
import type { MobileHomeData } from '../use-mobile-home-data'
import { botChatWorkspaces, isBotChatRow } from '../bots/bot-chat-workspaces'
import { MobileHomeProjectsBottomBar } from './MobileHomeProjectsBottomBar'
import { MobileHomePageEmpty } from './MobileHomePageEmpty'
import { useHomePageComputer } from './MobileHomePageComputer'
import { useProjectListCollapsed } from './use-project-list-collapsed'
import { useHomePanes } from '../menu/home-panes'
import {
  MobileHomePageHeader,
  MobileHomePageTitle,
  useMobileHomePageTitle
} from './MobileHomePageHeader'

/** Projects: every agent on every paired computer under the project it runs in, or grouped the way the user picked. */
export function MobileHomeProjectsPage(props: {
  data: MobileHomeData
  handlers: AgentListRowHandlers
  /** The tab is showing; a hidden tab keeps its list but drops its bar. */
  active: boolean
  /** What the bar and keyboard cover, for Home's toasts. */
  onBarHeightChange: (height: number) => void
  /** Absent while no computer is connected to start one on. */
  onNewWorkspace?: () => void
  /** The home indicator's room under the bar. */
  bottomInset: number
  /** Absent beside the menu, where a page has nothing to go back to. */
  onBack?: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { data } = props
  const hosts = data.sortedHosts
  const stored = useSerializedStoredState(
    DEFAULT_PROJECT_LIST_VIEW,
    loadProjectListView,
    saveProjectListView
  )
  const { refresh } = stored
  useEffect(() => refresh(), [refresh])
  const view = stored.value
  const [query, setQuery] = useState('')
  const [pickedHost, setPickedHost] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [barHeight, setBarHeight] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const moreRef = useRef<HostInstance>(null)
  // Beside the menu (two panes) ⋯ joins the title row, so an empty bar folds away; one pane keeps
  // it in the bar, which a closed iPhone Duo lays down its side column.
  const moreInTitle = useHomePanes() !== null
  const { onBarHeightChange } = props
  const onBarHeight = useCallback(
    (height: number) => {
      setBarHeight(height)
      onBarHeightChange(height)
    },
    [onBarHeightChange]
  )
  // An unpaired computer's filter falls back to every computer.
  const hostFilter = hosts.some((host) => host.id === pickedHost) ? pickedHost : null
  const { now } = data.agentList
  // Bots aren't projects: their chats and workers are on the Bots page and in Recents.
  const { bots, worktreeInfo } = data
  const botWorkers = useMemo(() => botChatWorkspaces({ bots, worktreeInfo }), [bots, worktreeInfo])
  const list = useMemo(
    () =>
      buildAgentList(data.agentList, {
        view,
        hostFilter,
        query,
        hidden: (row) => isBotChatRow(row, botWorkers)
      }),
    [data.agentList, view, hostFilter, query, botWorkers]
  )
  const nameDesktops = hosts.length > 1 && hostFilter === null
  const searching = query.trim().length > 0
  const folds = useProjectListCollapsed(view.groupBy, searching)
  // The idle fold has no heading of its own, so only headed groups fold all at once.
  const headedKeys = list.sections
    .filter((section) => section.kind !== 'idle')
    .map((section) => section.key)
  const allCollapsed = headedKeys.length > 0 && headedKeys.every(folds.isCollapsed)
  const foldAll =
    searching || headedKeys.length === 0 ? null : (
      <FoldAllButton
        allCollapsed={allCollapsed}
        onPress={() => folds.setAll(headedKeys, !allCollapsed)}
        disabled={!folds.loaded}
      />
    )
  const listed = useMemo(() => agentListRowsIn(list.sections), [list.sections])
  const unreadRows = listed.filter((row) => row.unread === true)
  const clearableRows = listed.filter((row) => row.clearable)
  const clearFinished = () => props.handlers.onClear(clearableRows)
  // The Done heading's Clear acts on Done alone; a failed agent under Failed stays.
  const clearSection = (section: AgentListSection) => {
    const rows = agentListRowsIn([section]).filter((row) => row.clearable)
    return rows.length > 0 ? () => props.handlers.onClear(rows) : undefined
  }
  const pullToRefresh = () => {
    setRefreshing(true)
    void data.refreshAgents().finally(() => setRefreshing(false))
  }
  const setView = (next: typeof view) => {
    stored.setValue(next)
    stored.persist(next)
  }

  const menuGroups: ActionSheetAction[][] = [
    [
      {
        id: 'mark-all-read',
        label: t('agents.options.markAllRead', 'Mark all read'),
        icon: CheckCheck,
        disabled: unreadRows.length === 0,
        onPress: () => props.handlers.onSetRead(unreadRows, true)
      },
      {
        id: 'clear-finished',
        label: t('agents.options.clearFinished', 'Clear finished'),
        icon: Trash2,
        disabled: clearableRows.length === 0,
        onPress: clearFinished
      }
    ]
  ]

  const filteredHosts = hosts.filter((host) => hostFilter === null || host.id === hostFilter)
  // A computer still dialing, or connected with its first list read pending, may yet have agents.
  const awaitingDesktop = filteredHosts.some((host) =>
    data.hostStates[host.id] === 'connected'
      ? !data.worktreeInfo[host.id]?.catalogUnavailable
      : !data.unreachableHosts.has(host.id)
  )
  const emptyState = (): ReactNode => {
    const trimmed = query.trim()
    if (trimmed) {
      return (
        <AgentsEmpty
          title={t('agents.list.noMatches', 'No agents match “{{query}}”', { query: trimmed })}
        />
      )
    }
    if (hosts.length === 0) {
      return (
        <AgentsEmpty
          title={t('agents.list.emptyTitle', 'No agents running')}
          message={t('agents.list.pairComputer', 'Pair a computer to see its agents here.')}
        />
      )
    }
    // "No agents running" is only true of a computer that answered.
    if (!list.anyLive) {
      return awaitingDesktop ? (
        <MobileStateView loading title={t('agents.list.loading', 'Loading agents…')} />
      ) : (
        <AgentsEmpty
          title={t('agents.list.noComputerTitle', 'No computer connected')}
          message={t('agents.list.noComputerBody', 'Agents show up here once a computer connects.')}
        />
      )
    }
    return (
      <AgentsEmpty
        title={t('agents.list.emptyTitle', 'No agents running')}
        message={t(
          'agents.list.emptyBody',
          'Start an agent in any workspace and it shows up here.'
        )}
      />
    )
  }

  const body = !data.hostCatalogLoaded
    ? null
    : list.sections.length === 0
      ? emptyState()
      : list.sections.map((section, index) => {
          const collapsed = folds.isCollapsed(section.key)
          return (
            <View key={section.key}>
              <AgentListSectionHeading
                section={section}
                host={hosts.find((host) => host.id === section.hostId) ?? null}
                nameDesktop={nameDesktops}
                first={index === 0}
                now={now}
                onClear={section.kind === 'done' ? clearSection(section) : undefined}
                expanded={!collapsed}
                onToggle={searching ? undefined : () => folds.toggle(section.key)}
              />
              {/* Status grouping hangs the idle fold on its last section, which folding keeps. */}
              {collapsed && !section.idleRows?.length ? null : (
                <MobileAgentListRows
                  rows={collapsed ? NO_ROWS : section.rows}
                  idleRows={section.idleRows}
                  idleKey={view.groupBy}
                  footer={section.footer}
                  nameDesktop={section.nameDesktop}
                  hosts={hosts}
                  now={now}
                  handlers={props.handlers}
                />
              )}
            </View>
          )
        })

  // Pull to refresh needs the fold settled after the scroll, not snapped.
  const tabTitle = useMobileHomePageTitle({ refreshable: true })
  const title = t('home.menu.projects', 'Projects')
  const allComputers = t('agents.filterSheet.allComputers', 'All computers')
  const filteredTitle = useHostDisplay(hosts.find((host) => host.id === hostFilter) ?? null).title
  const label = hostFilter === null ? allComputers : filteredTitle
  const computerOptions = useMemo(
    () => [{ value: ALL_COMPUTERS, label: allComputers }, ...hostPickerOptions([...hosts])],
    [allComputers, hosts]
  )
  const { computer, picker } = useHomePageComputer({
    label,
    state: hostFilter === null ? null : (data.hostStates[hostFilter] ?? 'disconnected'),
    pickerTitle: t('agents.filterSheet.computer', 'Computer'),
    options: computerOptions,
    selected: hostFilter ?? ALL_COMPUTERS,
    onPick: (value) => setPickedHost(value === ALL_COMPUTERS ? null : value),
    chooseLabel: t('home.tabs.chooseComputer', '{{desktop}}, choose another computer', {
      desktop: label
    })
  })
  // One computer has nothing to choose between, and its agents need no name.
  const shownComputer = hosts.length > 1 ? computer : null

  return (
    <>
      <MobileHomePageHeader
        title={title}
        tabTitle={tabTitle}
        onBack={props.onBack}
        computer={shownComputer}
        trailing={
          moreInTitle ? undefined : (
            <NavBarButton
              ref={moreRef}
              icon={Ellipsis}
              accessibilityLabel={t('agents.options.more', 'More')}
              active={menuOpen}
              onPress={() => setMenuOpen(true)}
            />
          )
        }
      />
      <ScrollAnimated.ScrollView
        {...tabTitle.scrollProps}
        contentContainerStyle={[
          { paddingBottom: barHeight + spacing.sm },
          isWideLayout && { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={pullToRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.textSecondary]}
          />
        }
      >
        <MobileHomePageTitle
          title={title}
          tabTitle={tabTitle}
          computer={shownComputer}
          // As the computer page's Projects header: Collapse all by the title, "+" at the end.
          accessory={
            <>
              {foldAll}
              {props.onNewWorkspace || moreInTitle ? <View style={styles.fill} /> : null}
              {props.onNewWorkspace ? (
                <SectionIconButton
                  accessibilityLabel={t('hostScreen.hostBottomBar.newWorkspace', 'New workspace')}
                  onPress={props.onNewWorkspace}
                />
              ) : null}
              {moreInTitle ? (
                <SectionIconButton
                  ref={moreRef}
                  icon={Ellipsis}
                  accessibilityLabel={t('agents.options.more', 'More')}
                  onPress={() => setMenuOpen(true)}
                />
              ) : null}
            </>
          }
        />
        <View style={styles.content}>{body}</View>
      </ScrollAnimated.ScrollView>
      {props.active ? (
        <MobileHomeProjectsBottomBar
          query={query}
          onQueryChange={setQuery}
          onCoveredHeightChange={onBarHeight}
          onNewWorkspace={props.onNewWorkspace}
          bottomInset={props.bottomInset}
          hosts={hosts}
          view={view}
          onViewChange={setView}
        />
      ) : null}
      <PullDownMenu
        visible={menuOpen}
        anchorRef={moreRef}
        groups={menuGroups}
        onClose={() => setMenuOpen(false)}
      />
      {picker}
    </>
  )
}

// The picker's value for every computer at once; host ids are never empty.
const ALL_COMPUTERS = ''
const NO_ROWS: readonly AgentListRow[] = []

function AgentListSectionHeading(props: {
  section: AgentListSection
  host: HostProfile | null
  nameDesktop: boolean
  first: boolean
  now: number
  /** The Done heading's "Clear": the same as Clear finished. */
  onClear?: () => void
  /** Folds the group's rows away; absent while searching, which shows every match. */
  expanded: boolean
  onToggle?: () => void
}) {
  const homeListStyles = useThemedStyles(homeListStylesSheet)
  const t = useMobileTranslation()
  const { section } = props
  const desktop = useHostDisplay(props.host).title
  if (section.kind === 'idle') {
    return <View style={homeListStyles.headinglessGroup} />
  }
  const titles: Partial<Record<AgentListSection['kind'], string>> = {
    'needs-you': t('agents.sections.needsYou', 'Needs you'),
    failed: t('agents.sections.failed', 'Failed'),
    working: t('agents.sections.working', 'Working'),
    done: t('agents.sections.done', 'Done'),
    desktop
  }
  const counted = section.kind !== 'workspace' && section.kind !== 'project'
  const seen = section.lastSeen
  const seenAgo =
    seen?.at === undefined
      ? null
      : props.now - seen.at < 60_000
        ? null
        : formatTimeAgo(seen.at, props.now, t)
  const aside = seen
    ? seen.offline
      ? seen.at === undefined
        ? t('agents.sections.offline', 'Offline')
        : seenAgo
          ? t('agents.sections.offlineSeenAgo', 'Offline · seen {{ago}} ago', { ago: seenAgo })
          : t('agents.sections.offlineSeenJustNow', 'Offline · seen just now')
      : seenAgo
        ? t('agents.sections.seenAgo', 'Seen {{ago}} ago', { ago: seenAgo })
        : t('agents.sections.seenJustNow', 'Seen just now')
    : props.nameDesktop && (section.kind === 'workspace' || section.kind === 'project')
      ? desktop
      : undefined
  return (
    <MobileHomeSectionHeading
      title={titles[section.kind] ?? section.title ?? ''}
      count={counted ? section.rows.length : undefined}
      aside={props.onClear ? t('agents.sections.clear', 'Clear') : aside}
      asideIcon={seen?.offline ? WifiOff : undefined}
      onAsidePress={props.onClear}
      expanded={props.expanded}
      onToggle={props.onToggle}
      first={props.first}
    />
  )
}

function AgentsEmpty(props: { title: string; message?: string }) {
  return <MobileHomePageEmpty icon={SquareTerminal} {...props} />
}

const stylesSheet = themedStyleSheet(() => ({
  content: { paddingHorizontal: spacing.lg },
  fill: { flex: 1 }
}))
