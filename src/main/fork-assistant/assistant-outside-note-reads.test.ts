// Plan 5.3: a read of what outside chats wrote is known however its path is spelled.
import { describe, expect, it, vi } from 'vitest'
import { readsOutsideNotes } from './assistant-outside-note-reads'

vi.mock('../bots/bot-home', () => ({
  botHomeFolder: (bot: { folder: string }) => `C:\\bots\\${bot.folder}`
}))

const home = { folder: 'assistant', folderWorkspaceId: 'ws-a' }

describe('reading the outside chats’ notes', () => {
  it('is caught in any case, through `.` segments, from a folder inside the home, or by full path', () => {
    const read = (params: unknown, method = 'files.read') => readsOutsideNotes(method, params, home)
    expect(read({ worktree: 'id:ws-a', relativePath: 'memory/./Notes/OUTSIDE.md' })).toBe(true)
    expect(
      read({ worktree: 'path:C:\\bots\\assistant\\memory\\notes', relativePath: 'outside.md' })
    ).toBe(true)
    expect(
      read(
        { worktree: 'id:ws-a', absolutePath: 'C:\\bots\\assistant\\memory\\notes\\outside.md' },
        'files.readTerminalArtifact'
      )
    ).toBe(true)
    expect(read({ worktree: 'id:ws-a', relativePath: 'memory/notes/review.md' })).toBe(false)
  })

  it('is caught for a content search over a folder that holds them, and not one beside them', () => {
    const search = (worktree: string) =>
      readsOutsideNotes('files.search', { worktree, query: 'x' }, home)
    expect(search('id:ws-a')).toBe(true)
    expect(search('path:C:\\bots')).toBe(true)
    expect(search('path:C:\\bots\\assistant\\projects')).toBe(false)
  })
})
