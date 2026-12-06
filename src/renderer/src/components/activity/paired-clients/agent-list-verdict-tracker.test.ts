import { expect, it } from 'vitest'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { makeTab } from '@/store/terminals/testing/terminal-tab.test-fixture'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { AgentPaneThread } from '../threads/activity-thread-types'
import {
  createAgentListVerdictTracker,
  type AgentListVerdictSources
} from './agent-list-verdict-tracker'

const worktree = makeWorktree({ id: 'workspace', repoId: 'repo' })

function thread(paneKey: string, overrides: Partial<AgentPaneThread> = {}): AgentPaneThread {
  return {
    paneKey,
    paneTitle: paneKey,
    worktree,
    repo: null,
    tab: makeTab({ id: paneKey.split(':')[0], worktreeId: worktree.id, title: paneKey }),
    agentType: 'claude',
    currentAgentState: null,
    currentAgentEntry: null,
    responsePreview: '',
    latestTimestamp: 1,
    latestEvent: null,
    events: [],
    unread: false,
    ...overrides
  }
}

function workerEntry(paneKey: string, parentPaneKey: string): AgentStatusEntry {
  return {
    state: 'working',
    prompt: '',
    updatedAt: 2,
    stateStartedAt: 2,
    stateHistory: [],
    paneKey,
    orchestration: { taskId: 'task', dispatchId: 'dispatch', parentPaneKey }
  }
}

function sources(threads: AgentPaneThread[]): AgentListVerdictSources {
  const byPane = new Map(threads.map((entry) => [entry.paneKey, entry]))
  return {
    threads,
    thread: (paneKey) => byPane.get(paneKey),
    statuses: new Map(),
    acknowledgedAt: {}
  }
}

it('keeps a chat working and not clearable while an agent it started runs', () => {
  const tracker = createAgentListVerdictTracker()
  const chat = thread('chat:leaf')
  const runningWorker = thread('worker:leaf', {
    currentAgentState: 'working',
    currentAgentEntry: workerEntry('worker:leaf', 'chat:leaf')
  })

  tracker.collect(sources([chat, runningWorker]))
  expect(tracker.snapshot()['chat:leaf']).toMatchObject({ status: 'working', clearable: false })
  expect(tracker.childWork('chat:leaf')).toBe('working')

  // A worker waiting on you: the chat says so beside its status; the worker's row keeps the count.
  const waitingWorker = { ...runningWorker, currentAgentState: 'waiting' as const }
  tracker.markPanes(['worker:leaf'])
  tracker.collect(sources([chat, waitingWorker]))
  expect(tracker.snapshot()['chat:leaf']).toMatchObject({ status: 'working', childNeedsYou: true })
  expect(tracker.childWork('chat:leaf')).toBe('needs-you')

  const finishedWorker = thread('worker:leaf', {
    events: [],
    latestEvent: null,
    currentAgentState: null,
    currentAgentEntry: null,
    paneEntry: { ...workerEntry('worker:leaf', 'chat:leaf'), state: 'done' }
  })
  tracker.markPanes(['worker:leaf'])
  tracker.collect(sources([chat, finishedWorker]))
  expect(tracker.snapshot()['chat:leaf']).toMatchObject({ status: 'done', clearable: true })
  expect(tracker.snapshot()['chat:leaf']).not.toHaveProperty('childNeedsYou')
  expect(tracker.childWork('chat:leaf')).toBeNull()
  // The chat's rows wake from its child work moving, not its verdict, which a failure would keep.
  expect(tracker.movedChildWork().has('chat:leaf')).toBe(true)
})
