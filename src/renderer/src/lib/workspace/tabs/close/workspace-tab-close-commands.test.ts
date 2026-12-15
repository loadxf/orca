import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

// A hostless chat proves no idle host, so admission reads it as busy, as a working agent's would be.
describe('closing a busy chat tab', () => {
  const initial = useAppStore.getState()

  function seed(skipCloseTerminalWithRunningProcessConfirm: boolean): void {
    setBotHostListing({ hosts: [{ hostId: 'local', state: 'live' }], updateNeeded: [] })
    publishBots([bot], { threadReplies: false, webhooks: false }, 'local')
    const side = chatTab('side', HOME)
    const lone = chatTab('lone', HOME, 'lone-group')
    const plain = chatTab('plain', OTHER)
    useAppStore.setState({
      settings: {
        ...getDefaultSettings('/fixture-home'),
        skipCloseTerminalWithRunningProcessConfirm
      },
      unifiedTabsByWorktree: { [HOME]: [home, side, lone], [OTHER]: [plain] },
      groupsByWorktree: {
        [HOME]: [
          { id: 'group', worktreeId: HOME, activeTabId: 'side', tabOrder: ['home', 'side'] },
          { id: 'lone-group', worktreeId: HOME, activeTabId: 'lone', tabOrder: ['lone'] }
        ],
        [OTHER]: [{ id: 'group', worktreeId: OTHER, activeTabId: 'plain', tabOrder: ['plain'] }]
      },
      folderWorkspaces: [makeFolderWorkspace({ id: 'home' }), makeFolderWorkspace({ id: 'other' })]
    })
  }

  afterEach(() => {
    useRunningTerminalCloseConfirmStore.getState().dismissRunningTerminalClose()
    setBotHostListing({ hosts: [], updateNeeded: [] })
    useAppStore.setState(initial, true)
  })

  it.each([false, true])(
    "only removes a bot's chat tab, without asking to stop it (skip preference %s)",
    (skipPreference) => {
      seed(skipPreference)
      const groupTabs = useAppStore.getState().unifiedTabsByWorktree[HOME]!
      createWorkspaceTabCloseCommands({ worktreeId: HOME, groupTabs }).closeItem('side')
      expect(closePrompt()).toBeNull()
      expect(tabIdsIn(HOME)).toEqual(['home', 'lone'])
    }
  )

  it("closes a bot's last tab in its group without asking", () => {
    seed(false)
    const groupTabs = useAppStore.getState().unifiedTabsByWorktree[HOME]!
    createWorkspaceTabCloseCommands({ worktreeId: HOME, groupTabs }).closeItem('lone')
    expect(closePrompt()).toBeNull()
    expect(tabIdsIn(HOME)).toEqual(['home', 'side'])
  })

  it('still asks before stopping a chat no bot owns, whose close stops its agent', async () => {
    seed(false)
    const groupTabs = useAppStore.getState().unifiedTabsByWorktree[OTHER]!
    createWorkspaceTabCloseCommands({ worktreeId: OTHER, groupTabs }).closeItem('plain')
    await vi.waitFor(() => expect(closePrompt()?.copyKind).toBe('chat-agent'))
    expect(tabIdsIn(OTHER)).toEqual(['plain'])
  })
})
