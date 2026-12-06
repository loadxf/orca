import { describe, expect, it } from 'vitest'
import type { RuntimeWorktreeAgentRow } from '../../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import type { HomeAgentEntry } from '../../worktree/catalog/home-worktree-info'
import { recentChatRows } from './recent-chats'

const NOW = 1_000_000

function entry(
  paneKey: string,
  parent: { childOf?: string; parentPaneKey?: string; taskTitle?: string; worker?: true } = {}
) {
  const agent: RuntimeWorktreeAgentRow = {
    paneKey,
    parentPaneKey: parent.parentPaneKey ?? null,
    ...(parent.worker ? { worker: parent.worker } : {}),
    state: 'working',
    agentType: 'claude',
    prompt: `chat ${paneKey}`,
    taskTitle: parent.taskTitle ?? null,
    displayName: null,
    lastAssistantMessage: null,
    toolName: null,
    toolInput: null,
    interrupted: false,
    stateStartedAt: NOW,
    updatedAt: NOW,
    ...(parent.parentPaneKey
      ? {}
      : {
          activity: {
            listed: true,
            status: 'working',
            unread: false,
            clearable: false,
            sortAt: NOW,
            title: `chat ${paneKey}`,
            ...(parent.childOf ? { childOf: parent.childOf } : {})
          }
        })
  }
  const row: HomeAgentEntry = {
    worktreeId: 'wt',
    workspaceName: 'wt',
    repo: 'r',
    branch: 'b',
    agent
  }
  return row
}

describe('recentChatRows', () => {
  it('lists main chats only, never a worker, live, orphaned or matched by a search', () => {
    const agents = [
      entry('lead'),
      entry('solo'),
      // Desktop lists a running worker on its own while child agents are hidden.
      entry('live-worker', { childOf: 'lead' }),
      // Its coordinator is gone and the desktop sent no verdict.
      entry('orphan-worker', { parentPaneKey: 'closed-lead' }),
      // No coordinator pane resolved at all; its dispatch still names it.
      entry('parentless-worker', { taskTitle: 'Make site photos look like regular camera shots' }),
      // Finished long ago: its dispatch aged out of the names, but the host's record keeps it a worker.
      entry('finished-worker', { worker: true })
    ]
    const input = {
      hosts: [{ id: 'host' }],
      hostStates: { host: 'connected' as const },
      worktreeInfo: { host: { hostId: 'host', totalWorktrees: 1, activeCount: 1, agents } },
      now: NOW
    }
    const keys = (query?: string) =>
      recentChatRows(input, query)
        .map((row) => row.key.slice('host:'.length))
        .sort()

    expect(keys()).toEqual(['lead', 'solo'])
    expect(keys('chat')).toEqual(['lead', 'solo'])
  })
})
