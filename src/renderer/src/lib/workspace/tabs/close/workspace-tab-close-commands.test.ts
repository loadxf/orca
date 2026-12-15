import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { useRunningTerminalCloseConfirmStore } from '@/store/slices/tabs/closing/running-terminal-close-confirm'
import { getDefaultSettings } from '../../../../../../shared/orca-profiles/constants'
import { publishBots, setBotHostListing } from '@/lib/bot-catalog-snapshot'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { makeTestBot } from '../../../../../../shared/bots/bot.test-fixture'
import type { Tab } from '../../../../../../shared/workspace-layout/tab-groups/tab-types'
import { createWorkspaceTabCloseCommands } from './workspace-tab-close-commands'

const HOME = 'folder:home'
const bot = makeTestBot({ id: 'home-bot', folderWorkspaceId: 'home', chatSessionId: 'home-chat' })
// Restored from a session saved before tabs carried a host.
const home: Tab = {
  id: 'home',
  entityId: 'home-chat',
  groupId: 'group',
  worktreeId: HOME,
  contentType: 'agent-session',
  label: 'Home',
  customLabel: null,
  color: null,
  sortOrder: 0,
  createdAt: 0
}

const openTabIds = (): string[] =>
  (useAppStore.getState().unifiedTabsByWorktree[HOME] ?? []).map((tab) => tab.id)

describe('closing a hostless Home', () => {
  const initial = useAppStore.getState()

  beforeEach(() => {
    setBotHostListing({ hosts: [{ hostId: 'local', state: 'live' }], updateNeeded: [] })
    publishBots([bot], { threadReplies: false, webhooks: false }, 'local')
    useAppStore.setState({
      unifiedTabsByWorktree: { [HOME]: [home] },
      groupsByWorktree: {
        [HOME]: [{ id: 'group', worktreeId: HOME, activeTabId: 'home', tabOrder: ['home'] }]
      },
      // Not yet this app's: its records have not arrived.
      folderWorkspaces: []
    })
  })

  afterEach(() => {
    setBotHostListing({ hosts: [], updateNeeded: [] })
    useAppStore.setState(initial, true)
  })

  it('keeps a Home that locked while its close was pending', () => {
    // Asked for while unlocked, as a pending admission or confirmation leaves it.
    const commands = createWorkspaceTabCloseCommands({ worktreeId: HOME, groupTabs: [home] })
    useAppStore.setState({ folderWorkspaces: [makeFolderWorkspace({ id: 'home' })] })
    commands.closeItem('home', { skipRunningProcessConfirm: true })
    expect(openTabIds()).toEqual(['home'])
  })

  it('closes it while nothing proves this app owns the workspace', () => {
    createWorkspaceTabCloseCommands({ worktreeId: HOME, groupTabs: [home] }).closeItem('home', {
      skipRunningProcessConfirm: true
    })
    expect(openTabIds()).toEqual([])
  })
})

const OTHER = 'folder:other'

function chatTab(id: string, worktreeId: string, groupId = 'group'): Tab {
  return { ...home, id, entityId: `${id}-chat`, worktreeId, groupId, label: id }
}

const closePrompt = () => useRunningTerminalCloseConfirmStore.getState().runningTerminalCloseConfirm
const tabIdsIn = (worktreeId: string): string[] =>
  (useAppStore.getState().unifiedTabsByWorktree[worktreeId] ?? []).map((tab) => tab.id)

// A hostless chat proves no idle host, so it reads as busy, as a working agent's would. Closing a
// busy chat used to ask "Stop the agent in this chat?" unless a bot owned it; main now keeps every
// closed chat working in the background, so no chat tab close asks.
describe('closing a busy chat tab', () => {
  const initial = useAppStore.getState()

  function seed(skipCloseTerminalWithRunningProcessConfirm: boolean): void {
    setBotHostListing({ hosts: [{ hostId: 'local', state: 'live' }], updateNeeded: [] })
    publishBots([bot], { threadReplies: false, webhooks: false }, 'local')
    const side = chatTab('side', HOME)
    const lone = chatTab('lone', HOME, 'lone-group')
    const plain = chatTab('plain', OTHER)
    const plainLast = chatTab('plain-last', OTHER, 'last-group')
    useAppStore.setState({
      settings: {
        ...getDefaultSettings('/fixture-home'),
        skipCloseTerminalWithRunningProcessConfirm
      },
      unifiedTabsByWorktree: { [HOME]: [home, side, lone], [OTHER]: [plain, plainLast] },
      groupsByWorktree: {
        [HOME]: [
          { id: 'group', worktreeId: HOME, activeTabId: 'side', tabOrder: ['home', 'side'] },
          { id: 'lone-group', worktreeId: HOME, activeTabId: 'lone', tabOrder: ['lone'] }
        ],
        [OTHER]: [
          { id: 'group', worktreeId: OTHER, activeTabId: 'plain', tabOrder: ['plain'] },
          {
            id: 'last-group',
            worktreeId: OTHER,
            activeTabId: 'plain-last',
            tabOrder: ['plain-last']
          }
        ]
      },
      folderWorkspaces: [makeFolderWorkspace({ id: 'home' }), makeFolderWorkspace({ id: 'other' })]
    })
  }

  function close(worktreeId: string, tabId: string): void {
    const groupTabs = useAppStore.getState().unifiedTabsByWorktree[worktreeId]!
    createWorkspaceTabCloseCommands({ worktreeId, groupTabs }).closeItem(tabId)
  }

  afterEach(() => {
    useRunningTerminalCloseConfirmStore.getState().dismissRunningTerminalClose()
    setBotHostListing({ hosts: [], updateNeeded: [] })
    useAppStore.setState(initial, true)
  })

  const cases = [
    ["a bot's chat", HOME, 'side', ['home', 'lone']],
    ["a bot's last chat in its group", HOME, 'lone', ['home', 'side']],
    ['a chat no bot owns', OTHER, 'plain', ['plain-last']],
    ['the last chat in a workspace group', OTHER, 'plain-last', ['plain']]
  ] as const
  it.each(
    cases.flatMap(([which, ...rest]) =>
      [false, true].map((skip) => [which, skip, ...rest] as const)
    )
  )(
    'removes %s at once, without asking to stop it (skip preference %s)',
    (_which, skipPreference, worktreeId, tabId, left) => {
      seed(skipPreference)
      close(worktreeId, tabId)
      expect(tabIdsIn(worktreeId)).toEqual(left)
      expect(closePrompt()).toBeNull()
    }
  )
})
