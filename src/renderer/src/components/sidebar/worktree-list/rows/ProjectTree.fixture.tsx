// The Projects list as the owner reads it: project headers, their workspaces, and a parent whose
// worker workspaces hang under it. Headers and rows use the real sidebar renderers.
import React, { useRef } from 'react'
import { useAppStore } from '@/store'
import { getDefaultSettings } from '../../../../../../shared/orca-profiles/constants'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import {
  FIXTURE_REPO,
  makeWorktree,
  seedWorkspaces,
  type WorkspaceSeed
} from '../../worktree-card-slot-fixture-seeds'
import { useWorktreeSidebarHeaderDrag } from '../drag/use-header-drag'
import type { RenderRow } from '../listing/render-row'
import { estimateRenderRowSize } from '../viewport/virtual-rows'
import { LineageGuidesFixturePreview } from './lineage-guides-fixture-preview'
import { renderWorktreeSectionHeaderRow } from './SectionHeader'
import type { SectionHeaderRowContext } from './section-header-row-context'

const now = Date.now()

function project(id: string, name: string, badgeColor: string): Repo {
  return { id, path: `/repo/${name}`, displayName: name, badgeColor, addedAt: 0 }
}

const SITE = project('repo-site', 'missionready-website', '#2563eb')
const APP = project('repo-app', 'Leoai', '#7c3aed')

type TreeNode = {
  seed: WorkspaceSeed
  repo: Repo
  depth: number
  edit?: Partial<Worktree>
}

const CHILDREN = ['wt-phase2', 'wt-faceid', 'wt-search', 'wt-guide']

const TREE: TreeNode[] = [
  {
    repo: FIXTURE_REPO,
    depth: 0,
    edit: {
      displayName: 'Mobile audit fixes and follow-ups (Dec 6)',
      branch: 'loadxf/mobile-audit'
    },
    seed: {
      id: 'wt-audit',
      name: 'mobile-audit',
      agents: [{ agentType: 'claude', state: 'working', minutesAgo: 0, toolName: 'Edit' }]
    }
  },
  {
    repo: FIXTURE_REPO,
    depth: 0,
    seed: {
      id: 'wt-bump',
      name: 'bump-electron-38',
      agents: [{ agentType: 'codex', state: 'done', minutesAgo: 95, message: 'Bumped Electron' }]
    }
  },
  {
    repo: SITE,
    depth: 0,
    edit: { displayName: 'master', branch: 'master', isMainWorktree: true },
    seed: {
      id: 'wt-master',
      name: 'master',
      agents: [{ agentType: 'claude', state: 'done', minutesAgo: 15 * 60, message: 'Done' }]
    }
  },
  {
    repo: APP,
    depth: 0,
    edit: { displayName: 'Fix app issues and polish', branch: 'leo/fix-app-issues' },
    seed: {
      id: 'wt-fix',
      name: 'fix-app-issues',
      agents: [{ agentType: 'claude', state: 'done', minutesAgo: 24 * 60, message: 'Done' }]
    }
  },
  ...['phase2-review', 'faceid-review', 'search-review', 'field-guide-review'].map(
    (name, index): TreeNode => ({
      repo: APP,
      depth: 1,
      seed: {
        id: CHILDREN[index],
        name,
        agents:
          index === 1
            ? []
            : [
                {
                  agentType: index === 0 ? 'codex' : 'claude',
                  state: index === 0 ? 'working' : 'done',
                  minutesAgo: (index + 1) * 24 * 60,
                  message: 'Reviewed'
                }
              ],
        lastActivityMinutesAgo: 2 * 24 * 60
      }
    })
  )
]

const worktrees = new Map<string, Worktree>(
  TREE.map(({ seed, repo, edit }) => [
    seed.id,
    { ...makeWorktree(seed, now), repoId: repo.id, ...edit }
  ])
)

function header(repo: Repo, count: number): GroupHeaderRow {
  return {
    type: 'header',
    key: `repo:${repo.id}`,
    label: repo.displayName,
    count,
    icon: { kind: 'project' },
    repo
  }
}

const ROWS: RenderRow[] = [FIXTURE_REPO, SITE, APP].flatMap((repo): RenderRow[] => {
  const nodes = TREE.filter((node) => node.repo === repo)
  return [
    header(repo, nodes.length),
    ...nodes.map(({ seed, depth }): RenderRow => {
      const children = depth === 0 && seed.id === 'wt-fix' ? CHILDREN : []
      return {
        type: 'item',
        rowKey: seed.id,
        sectionKey: `repo:${repo.id}`,
        worktree: worktrees.get(seed.id)!,
        repo,
        depth,
        groupDepth: 0,
        isLastLineageChild: false,
        lineageChildCount: children.length,
        lineageChildWorktreeIds: children,
        lineageGroupKey: children.length > 0 ? seed.id : undefined,
        lineageCollapsed: false
      }
    })
  ]
})

const noop = (): void => {}

function ProjectTreePreview(): React.JSX.Element {
  const projectGroups = useAppStore((s) => s.projectGroups)
  const scrollRef = useRef<HTMLDivElement>(null)
  const headerDrag = useWorktreeSidebarHeaderDrag({
    rows: ROWS,
    renderRows: ROWS,
    firstHeaderIndex: 0,
    allRepoIds: [FIXTURE_REPO.id, SITE.id, APP.id],
    repoMap: new Map([FIXTURE_REPO, SITE, APP].map((repo) => [repo.id, repo])),
    projectGroups,
    groupBy: 'repo',
    projectOrderBy: 'recent',
    scrollRef,
    onReorderHostSections: noop,
    onHostDragActiveChange: noop,
    onScrollIntent: noop
  })
  const ctx: SectionHeaderRowContext = {
    groupBy: 'repo',
    collapsedGroups: new Set(),
    workspaceStatuses: [],
    projectGroups,
    highlightedRevealRowKey: null,
    dragOverStatus: null,
    pinDragOver: false,
    headerDrag,
    getCachedFolderWorkspacePathStatus: () => null,
    toggleGroupWithScrollAnchor: noop,
    projectActions: {
      getWorktreeVisibilityDefaults: () => undefined,
      onOpenRepoSettings: noop,
      onOpenWorktreeVisibility: noop,
      onCreateGroupFromRepo: noop,
      onMoveProjectToGroup: noop,
      onRemoveProjectFromGroup: noop,
      onRemoveProject: noop,
      onCreateForRepo: noop
    },
    onRenameProjectGroup: noop,
    onDeleteProjectGroup: noop,
    onCreateFolderWorkspace: noop,
    onWorkspaceStatusDragOver: noop,
    onWorkspaceStatusDragLeave: noop,
    onWorkspacePinDragOver: noop,
    onWorkspacePinDragLeave: noop,
    onWorkspaceStatusDrop: noop
  }
  const renderHeader = (row: GroupHeaderRow, index: number): React.ReactNode => (
    // As in the virtual list: an absolutely placed header in a slot as tall as the list sizes it.
    <div className="relative" style={{ height: estimateRenderRowSize(ROWS, index, 0, null) }}>
      {renderWorktreeSectionHeaderRow({
        ctx,
        row,
        vItem: { key: row.key, index, start: 0, end: 0, size: 0, lane: 0 },
        isActiveStickyHeader: false,
        hasStickyHost: false,
        hasHeaderTopSpacing: index > 0,
        measureVirtualRowElement: noop
      })}
    </div>
  )
  return (
    <div ref={scrollRef}>
      <LineageGuidesFixturePreview
        rows={ROWS}
        newCardStyle
        activeWorktreeId="wt-audit"
        renderHeader={renderHeader}
      />
    </div>
  )
}

function setup(): void {
  seedWorkspaces(
    TREE.map(({ seed }) => seed),
    now
  )
  useAppStore.setState({
    settings: { ...getDefaultSettings('/home/fixture'), experimentalNewWorktreeCardStyle: true },
    // The owner's card properties.
    worktreeCardProperties: ['status', 'unread', 'branch', 'pr', 'ports'],
    repos: [FIXTURE_REPO, SITE, APP],
    worktreesByRepo: {
      [FIXTURE_REPO.id]: TREE.filter((n) => n.repo === FIXTURE_REPO).map((n) =>
        worktrees.get(n.seed.id)!
      ),
      [SITE.id]: [worktrees.get('wt-master')!],
      [APP.id]: TREE.filter((n) => n.repo === APP).map((n) => worktrees.get(n.seed.id)!)
    }
  })
}

export const grouped = defineFixture({
  width: 340,
  setup,
  render: () => <ProjectTreePreview />
})
