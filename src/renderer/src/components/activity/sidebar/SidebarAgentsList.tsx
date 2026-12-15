import React, { useCallback, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { SidebarActivityBadge, useSidebarActivitySummary } from './sidebar-activity-badge'
import { activityThreadStatusId } from '@/components/activity/threads/activity-thread-presentation'
import { agentListStatusNeedsYou } from '../../../../../shared/agent-status/presentation/agent-list-status'
import { Input } from '@/components/ui/input'
import { useAppStore } from '@/store'
import { readBots, subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { AccessEntryRow } from '../inbox/activity-inbox-entries'
import { useActivityInboxBotSources } from '../inbox/ActivityInboxBotRows'
import { SidebarActivityBotItems } from './SidebarActivityBotItems'
import { terminalActivityApproval } from '../inbox/activity-inbox'
import { useTranslate } from '@/i18n/use-translate'
import { hasActivityThreadWorkspace } from '@/components/activity/thread-list/activity-thread-actions'
import { useActivityThreadActionBindings } from '@/components/activity/thread-list/use-activity-thread-action-bindings'
import { ActivityThreadListPane } from '@/components/activity/thread-list/activity-thread-list-pane'
import { useAgentPaneThreads } from '@/components/activity/threads/use-agent-pane-threads'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import { getFocusedAgentPaneKeyForWorktree } from '@/components/sidebar/workspace-card/activity/focused-agent-row-highlight'
import '@/components/activity/thread-list/activity-thread-controls'
import { ActivityThreadOptionsMenu } from '@/components/activity/thread-list/activity-thread-options-menu'
import {
  ActivityApprovalRows,
  isApprovalMirror,
  useActivityApprovals
} from '../approvals/ActivityApprovalRows'
import type {
  ActivityGroupBy,
  ThreadReadFilter
} from '../../../../../shared/agent-status/presentation/agents-view-thread-filters'
import {
  selectDetectedWorktreesByRepo,
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'

/** Select threads by revealing their existing panes; threads whose panes are gone remain listed but inert. */
export type SidebarAgentsListProps = {
  active?: boolean
  readFilter: ThreadReadFilter
  setReadFilter: (filter: ThreadReadFilter) => void
  groupBy: ActivityGroupBy
  setGroupBy: (groupBy: ActivityGroupBy) => void
  query: string
  setQuery: (query: string) => void
  badgeTarget?: HTMLElement | null
  badgeTooltipTarget?: HTMLElement | null
  optionsTarget?: HTMLElement | null
  scrollTopRef?: React.MutableRefObject<number>
}

export default function SidebarAgentsList({
  active = true,
  badgeTarget,
  badgeTooltipTarget,
  ...listProps
}: SidebarAgentsListProps): React.JSX.Element | null {
  useTranslation()
  const t = useTranslate()
  const approvals = useActivityApprovals()
  const focusFallback = useRef<HTMLDivElement>(null)
  const sources = useActivityInboxBotSources()
  const { requests } = sources
  const bots = useSyncExternalStore(subscribeToBotChanges, readBots)
  const { providerSessions, workerDispatches } = approvals
  const excludeThread = useCallback(
    (thread: AgentPaneThread) => isApprovalMirror(thread, { providerSessions, workerDispatches }),
    [providerSessions, workerDispatches]
  )
  const showChildAgents = useAppStore((s) => s.agentsShowChildAgents)
  const selectedPaneKey = useAppStore((s) =>
    active && s.activeWorktreeId ? getFocusedAgentPaneKeyForWorktree(s, s.activeWorktreeId) : null
  )

  const threads = useAgentPaneThreads({
    query: listProps.query,
    readFilter: listProps.readFilter,
    groupBy: listProps.groupBy,
    selectedPaneKey,
    showChildAgents,
    excludeThread,
    badgeOnly: !active
  })
  const { visibleThreads } = threads

  const itemCount = sources.bots.reduce((count, source) => count + source.count, 0)
  const counts = { attention: approvals.count + requests.length + itemCount, working: 0 }
  for (const thread of visibleThreads) {
    if (!thread.currentAgentState) {
      continue
    }
    const status = activityThreadStatusId(thread)
    if (agentListStatusNeedsYou(status) || terminalActivityApproval(thread.currentAgentEntry)) {
      counts.attention += 1
    } else if (status === 'working' || status === 'monitoring') {
      counts.working += 1
    }
  }

  const summary = useSidebarActivitySummary(counts)
  const badge = (
    <>
      {badgeTarget ? createPortal(<SidebarActivityBadge summary={summary} />, badgeTarget) : null}
      {badgeTooltipTarget && summary ? createPortal(summary, badgeTooltipTarget) : null}
    </>
  )
  if (!active) {
    return badge
  }

  const hasPriorityRows =
    approvals.assistant.length > 0 || approvals.count + requests.length + itemCount > 0
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {badge}
      <div
        ref={focusFallback}
        role="group"
        aria-label={t('dashboardPopout.bucket.attention', 'Needs You')}
        tabIndex={-1}
        className="shrink-0 outline-none"
      >
        {hasPriorityRows ? (
          <ul
            aria-label={t('fork.assistant.asks.title', 'Waiting for your OK')}
            className="max-h-48 overflow-y-auto px-1.5 scrollbar-sleek"
          >
            <ActivityApprovalRows approvals={approvals} focusFallback={focusFallback} />
            <SidebarActivityBotItems sources={sources.bots} />
            {requests.map((request) => (
              <AccessEntryRow
                key={`${request.hostId}:${request.requestId}`}
                entry={{
                  kind: 'access',
                  key: `${request.hostId}:${request.requestId}`,
                  at: request.createdAt,
                  request,
                  bot:
                    bots.find((bot) => bot.id === request.botId && bot.hostId === request.hostId) ??
                    null
                }}
                selected={false}
                onOpened={() => {}}
              />
            ))}
          </ul>
        ) : null}
      </div>
      <SidebarAgentsListBody {...listProps} threads={threads} hasPriorityRows={hasPriorityRows} />
    </div>
  )
}

function SidebarAgentsListBody({
  readFilter,
  setReadFilter,
  groupBy,
  setGroupBy,
  query,
  setQuery,
  optionsTarget,
  scrollTopRef,
  threads,
  hasPriorityRows
}: Omit<SidebarAgentsListProps, 'active' | 'badgeTarget' | 'badgeTooltipTarget'> & {
  threads: ReturnType<typeof useAgentPaneThreads>
  hasPriorityRows: boolean
}): React.JSX.Element {
  const t = useTranslate()
  // Subscribe here because the translated search row mounts conditionally.
  useTranslation()
  const compactMode = useAppStore((s) => s.agentsCompactMode)
  const setCompactMode = useAppStore((s) => s.setAgentsCompactMode)
  const showSearch = useAppStore((s) => s.agentsShowSearch)
  const setShowSearch = useAppStore((s) => s.setAgentsShowSearch)
  const showChildAgents = useAppStore((s) => s.agentsShowChildAgents)
  const setShowChildAgents = useAppStore((s) => s.setAgentsShowChildAgents)
  const activityFilterInputRef = useRef<HTMLInputElement | null>(null)

  const handleShowSearchChange = useCallback(
    (visible: boolean) => {
      setShowSearch(visible)
      if (!visible) {
        setQuery('')
        return
      }
      // Focus after the newly visible input mounts.
      requestAnimationFrame(() => activityFilterInputRef.current?.focus())
    },
    [setQuery, setShowSearch]
  )

  const {
    storeData,
    effectiveSelectedPaneKey,
    visibleThreads,
    markAllReadThreads,
    visibleThreadGroups
  } = threads

  const {
    markThreadRead,
    markThreadUnread,
    markThreadsRead,
    markThreadsUnread,
    selectThread,
    jumpToWorkspace,
    markAllThreadsRead,
    hasUnreadThreads,
    hasCompletedThreads,
    handleClearCompleted
  } = useActivityThreadActionBindings({
    visibleThreads,
    markAllReadThreads,
    acknowledgeAgents: storeData.acknowledgeAgents,
    unacknowledgeAgents: storeData.unacknowledgeAgents
  })

  const worktreesByRepo = selectWorktreesByRepo(storeData)
  const detectedWorktreesByRepo = selectDetectedWorktreesByRepo(storeData)
  const folderWorkspaces = selectFolderWorkspaces(storeData)

  const canJumpToWorkspace = useCallback(
    (thread: Parameters<typeof hasActivityThreadWorkspace>[0]) =>
      hasActivityThreadWorkspace(thread, {
        worktreesByRepo,
        detectedWorktreesByRepo,
        folderWorkspaces,
        floatingWorkspacePath: storeData.floatingWorkspacePath,
        defaultHostId: storeData.defaultHostId
      }),
    [
      worktreesByRepo,
      detectedWorktreesByRepo,
      folderWorkspaces,
      storeData.floatingWorkspacePath,
      storeData.defaultHostId
    ]
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showSearch ? (
        <div className="shrink-0 border-b border-border px-2 py-1.5">
          <Input
            ref={activityFilterInputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                handleShowSearchChange(false)
              }
            }}
            placeholder={t(
              'auto.components.activity.ActivityPrototypePage.795cbf26e2',
              'Filter...'
            )}
            className="h-7 w-full text-[11px] shadow-none focus-visible:ring-0"
            aria-label={t('auto.components.activity.ActivityPrototypePage.search', 'Search')}
          />
        </div>
      ) : null}
      <ActivityThreadListPane
        activityFilterInputRef={activityFilterInputRef}
        query={query}
        onQueryChange={setQuery}
        groupBy={groupBy}
        onGroupByChange={setGroupBy}
        readFilter={readFilter}
        onReadFilterChange={setReadFilter}
        compactMode={compactMode}
        showChildAgents={showChildAgents}
        hasUnreadThreads={hasUnreadThreads}
        onCompactModeChange={setCompactMode}
        onShowChildAgentsChange={setShowChildAgents}
        onMarkAllThreadsRead={markAllThreadsRead}
        hasCompletedThreads={hasCompletedThreads}
        onClearCompleted={handleClearCompleted}
        visibleThreadGroups={visibleThreadGroups}
        visibleThreadCount={visibleThreads.length}
        hideEmptyState={hasPriorityRows}
        selectedPaneKey={effectiveSelectedPaneKey}
        onSelectThread={selectThread}
        onJumpToWorkspace={jumpToWorkspace}
        onMarkThreadRead={markThreadRead}
        onMarkThreadUnread={markThreadUnread}
        onMarkThreadsRead={markThreadsRead}
        onMarkThreadsUnread={markThreadsUnread}
        canJumpToWorkspace={canJumpToWorkspace}
        allowMarkUnreadWhenSelected
        showJumpAction={false}
        showFilterControls={false}
        showOptionsMenu={false}
        showInlineActions={false}
        scrollTopRef={scrollTopRef}
      />
      {optionsTarget
        ? createPortal(
            <ActivityThreadOptionsMenu
              groupBy={groupBy}
              onGroupByChange={setGroupBy}
              compactMode={compactMode}
              showChildAgents={showChildAgents}
              hasUnreadThreads={hasUnreadThreads}
              hasCompletedThreads={hasCompletedThreads}
              onCompactModeChange={setCompactMode}
              onShowChildAgentsChange={setShowChildAgents}
              onMarkAllThreadsRead={markAllThreadsRead}
              onClearCompleted={handleClearCompleted}
              showSearch={showSearch}
              onShowSearchChange={handleShowSearchChange}
              unreadOnly={readFilter === 'unread'}
              onUnreadOnlyChange={(unreadOnly) => setReadFilter(unreadOnly ? 'unread' : 'all')}
            />,
            optionsTarget
          )
        : null}
    </div>
  )
}
