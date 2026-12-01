import { describe, expect, it } from 'vitest'
import type { BotChatTreeChat, BotChatTreeWorker } from './bot-chat-tree'
import { buildBotSidebarTree } from './bot-sidebar-tree'

const running = (worktreeId: string): BotChatTreeWorker => ({
  key: worktreeId,
  title: worktreeId,
  state: 'running',
  startedAt: 1,
  worktreeId
})

function chat(chatId: string, tab: boolean, workers: string[]): BotChatTreeChat {
  return {
    chatId,
    title: chatId,
    origin: 'side',
    live: 'idle',
    lastActiveAt: 1,
    unread: false,
    closed: false,
    tab,
    running: workers.map(running),
    runningTotal: workers.length,
    finished: [],
    finishedTotal: 0,
    failedTotal: 0
  }
}

// 'greeting' has a tab here; 'elsewhere' has none. The fork lists every chat of the bot (plan B08),
// so both list. 'orphan' sits under a chat the read does not have, so no listed chat has it.
const CHATS = [chat('greeting', true, ['mine']), chat('elsewhere', false, ['theirs-1', 'theirs-2'])]
const WORKSPACE_CHATS = {
  mine: 'greeting',
  'theirs-1': 'elsewhere',
  'theirs-2': 'elsewhere',
  orphan: 'gone'
}
const WORKSPACES = [{ id: 'theirs-1' }, { id: 'mine' }, { id: 'theirs-2' }, { id: 'orphan' }]

function tree(activeLineId: string | null) {
  return buildBotSidebarTree({
    chats: CHATS,
    workspaces: WORKSPACES,
    workspaceChats: WORKSPACE_CHATS,
    foldOf: () => 'open',
    stepsOf: () => 0,
    activeLineId
  })
}

describe('buildBotSidebarTree', () => {
  it('lists a running worker only under a listed chat', () => {
    const view = tree(null)
    expect(view.chats.map((c) => [c.chat.chatId, c.lines.map((l) => l.id)])).toEqual([
      ['greeting', ['mine']],
      ['elsewhere', ['theirs-1', 'theirs-2']]
    ])
    expect(view.stray).toEqual([])
  })

  it('still shows the open workspace when no listed chat has it', () => {
    expect(tree('orphan').stray.map((l) => l.id)).toEqual(['orphan'])
    expect(tree('mine').stray).toEqual([])
  })
})
