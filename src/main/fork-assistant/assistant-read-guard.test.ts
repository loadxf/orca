// Decision 35 and plan 13: a bot other than the assistant is refused the assistant's memory and chats
// on every read. Every command that could return a chat's or memory's content is classified, so a
// new one fails here until it is.
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { isWindowsAbsolutePathLike } from '../../shared/file-access/cross-platform-path'
import { botHomeFolder } from '../bots/bot-home'
import { eraseRpcMethods } from '../runtime/rpc/core'
import { ALL_RPC_METHODS } from '../runtime/rpc/methods/rpc-method-registry'
import { setForkCaller, type ForkCaller } from '../fork-bots/fork-caller'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import {
  BOT_DATA_READS,
  NO_BOT_DATA_READS,
  READ_REVIEWED_NAMESPACES,
  assertMayReadAssistant
} from './assistant-read-guard'

// The assistant's chat; a worker it started was dispatched from that chat, and its terminal runs in
// its home.
const ITS_CHAT = '5c3d0f6e-2b7a-4c1e-9f40-8d2a1b6c7e90'
vi.mock('../fork-bots/fork-session-bot', () => ({
  forkBotOfSession: (sessionId: string) =>
    sessionId === '5c3d0f6e-2b7a-4c1e-9f40-8d2a1b6c7e90'
      ? { botId: 'assistant', agent: false, name: 'Assistant' }
      : null
}))

const HOME = { id: 'assistant', folder: 'assistant', folderWorkspaceId: 'ws-assistant' }

const allNames = eraseRpcMethods(ALL_RPC_METHODS).map((method) => method.name)

function context(caller: ForkCaller | 'window') {
  const value = {
    caller: caller === 'window' ? DESKTOP_RPC_CALLER : LOCAL_CLI_RPC_CALLER,
    runtime: {
      bots: { list: () => [HOME] },
      getOrchestrationDb: () => ({
        getDispatchContextById: () => ({ creator_orca_session_id: ITS_CHAT }),
        getDispatchContext: () => ({ creator_orca_session_id: ITS_CHAT })
      }),
      terminalWorktreeId: () => 'folder:ws-assistant',
      ensureStructuredAgentSessionHost: async () => {}
    }
  }
  if (caller !== 'window') {
    setForkCaller(value, caller)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard reads only caller, bots, the dispatch lookups and terminalWorktreeId.
  return value as unknown as Parameters<typeof assertMayReadAssistant>[1]
}

/** Params that point each kind of read at the assistant. */
function aimedAtAssistant(method: string): unknown {
  const read = BOT_DATA_READS[method]!
  if (!('field' in read)) {
    return {}
  }
  const targets: Record<typeof read.kind, string> = {
    bot: 'assistant',
    chat: ITS_CHAT,
    'session-address': `orca_session_id:${ITS_CHAT}`,
    dispatch: 'd1',
    task: 't1',
    workspace: 'id:folder:ws-assistant',
    'server-path': botHomeFolder(HOME),
    terminal: 'term_1'
  }
  const target = targets[read.kind]
  return read.field.reduceRight<unknown>((inner, key) => ({ [key]: inner }), target)
}

const otherBot: ForkCaller = { kind: 'bot', botId: 'builder', sessionId: 'b', agent: false }
const itself: ForkCaller = { kind: 'bot', botId: 'assistant', sessionId: ITS_CHAT, agent: false }
const read = (method: string, who: ForkCaller | 'window') => () =>
  assertMayReadAssistant(
    { method, params: aimedAtAssistant(method) },
    context(who),
    () => 'assistant',
    () => true
  )

describe('reads of the assistant', () => {
  it('classifies every command that could return a chat or memory, so a new one fails', () => {
    const reviewed = new Set<string>(READ_REVIEWED_NAMESPACES)
    const noData = new Set(
      Object.entries(NO_BOT_DATA_READS).flatMap(([namespace, names]) =>
        names.split(' ').map((name) => `${namespace}.${name}`)
      )
    )
    const unclassified = allNames.filter(
      (name) => reviewed.has(name.split('.')[0]!) && !(name in BOT_DATA_READS) && !noData.has(name)
    )
    expect(unclassified).toEqual([])
    const known = new Set(allNames)
    expect([...Object.keys(BOT_DATA_READS), ...noData].filter((name) => !known.has(name))).toEqual(
      []
    )
  })

  it('refuses another bot or an unproven agent every read aimed at it; lets the owner and itself', () => {
    const located = Object.entries(BOT_DATA_READS).filter(([, kind]) => kind.kind !== 'in-handler')
    for (const [method] of located) {
      expect(read(method, otherBot)).toThrow('fork_memory_not_shared')
      expect(read(method, { kind: 'unknown' })).toThrow('fork_memory_not_shared')
      expect(read(method, 'window')).not.toThrow()
    }
    for (const [method, kind] of located) {
      if (kind.kind !== 'app-only') {
        expect(read(method, itself)).not.toThrow()
      }
    }
  })

  it('refuses a chat read it cannot place yet, until the chat host is up', () => {
    const before = () =>
      assertMayReadAssistant(
        { method: 'agent.read', params: { id: 'any-chat' } },
        context(otherBot),
        () => 'assistant',
        () => false
      )
    expect(before).toThrow('try again')
    expect(() =>
      assertMayReadAssistant(
        { method: 'agent.read', params: { id: 'any-chat' } },
        context('window'),
        () => 'assistant',
        () => false
      )
    ).not.toThrow()
  })

  it('leaves reads of another bot alone', () => {
    expect(() =>
      assertMayReadAssistant(
        { method: 'bots.memory.read', params: { botId: 'builder' } },
        context(otherBot),
        () => 'assistant',
        () => true
      )
    ).not.toThrow()
  })

  it('refuses files.readDocPreviewChunk, files.listMarkdownDocuments, and files.browseServerDir aimed at the assistant', () => {
    const assistantHome = botHomeFolder(HOME)
    const calls = [
      {
        method: 'files.readDocPreviewChunk',
        params: {
          worktree: 'id:folder:ws-assistant',
          relativePath: 'MEMORY.md',
          entryRelativePath: 'MEMORY.md',
          implicitRootRelativePath: null,
          authorizedRootRelativePaths: [],
          offset: 0,
          length: 65536
        }
      },
      { method: 'files.listMarkdownDocuments', params: { worktree: 'id:folder:ws-assistant' } },
      { method: 'files.browseServerDir', params: { path: assistantHome } },
      { method: 'files.browseServerDir', params: { path: join(assistantHome, 'memory') } }
    ]
    for (const request of calls) {
      expect(() =>
        assertMayReadAssistant(
          request,
          context(otherBot),
          () => 'assistant',
          () => true
        )
      ).toThrow('fork_memory_not_shared')
      expect(() =>
        assertMayReadAssistant(
          request,
          context({ kind: 'unknown' }),
          () => 'assistant',
          () => true
        )
      ).toThrow('fork_memory_not_shared')
      expect(() =>
        assertMayReadAssistant(
          request,
          context('window'),
          () => 'assistant',
          () => true
        )
      ).not.toThrow()
      expect(() =>
        assertMayReadAssistant(
          request,
          context(itself),
          () => 'assistant',
          () => true
        )
      ).not.toThrow()
    }
    // Browsing outside the assistant's home remains allowed.
    expect(() =>
      assertMayReadAssistant(
        { method: 'files.browseServerDir', params: { path: '~' } },
        context(otherBot),
        () => 'assistant',
        () => true
      )
    ).not.toThrow()
  })

  it('refuses files.readChatImage, terminal artifact reads, stat, pathsExist, and resolveTerminalPath aimed at the assistant', () => {
    const assistantHome = botHomeFolder(HOME)
    const calls = [
      {
        method: 'files.readChatImage',
        params: { worktree: 'id:folder:ws-builder', path: join(assistantHome, 'secret.png') }
      },
      {
        method: 'files.readChatImage',
        params: {
          worktree: 'id:folder:ws-builder',
          path: isWindowsAbsolutePathLike(assistantHome)
            ? `\\\\?\\${join(assistantHome, 'secret.png')}`
            : `file://${join(assistantHome, 'secret.png')}`
        }
      },
      {
        method: 'files.readTerminalArtifact',
        params: {
          worktree: 'id:folder:ws-builder',
          grantId: 'g1',
          absolutePath: join(assistantHome, 'MEMORY.md')
        }
      },
      {
        method: 'files.readTerminalArtifactChunk',
        params: {
          worktree: 'id:folder:ws-builder',
          grantId: 'g1',
          absolutePath: join(assistantHome, 'MEMORY.md'),
          offset: 0,
          length: 1024
        }
      },
      {
        method: 'files.readTerminalArtifactPreview',
        params: {
          worktree: 'id:folder:ws-builder',
          grantId: 'g1',
          absolutePath: join(assistantHome, 'MEMORY.md')
        }
      },
      {
        method: 'files.statTerminalArtifact',
        params: {
          worktree: 'id:folder:ws-builder',
          grantId: 'g1',
          absolutePath: join(assistantHome, 'MEMORY.md')
        }
      },
      {
        method: 'files.resolveTerminalPath',
        params: {
          worktree: 'id:folder:ws-builder',
          pathText: join(assistantHome, 'MEMORY.md')
        }
      },
      {
        method: 'files.resolveTerminalPath',
        params: {
          worktree: 'id:folder:ws-builder',
          cwd: assistantHome,
          pathText: 'MEMORY.md'
        }
      },
      {
        method: 'files.resolveTerminalPath',
        params: {
          worktree: 'id:folder:ws-builder',
          terminal: 'term_1',
          pathText: 'MEMORY.md'
        }
      },
      {
        method: 'files.stat',
        params: { worktree: 'id:folder:ws-assistant', relativePath: 'MEMORY.md' }
      },
      {
        method: 'files.pathsExist',
        params: { worktree: 'id:folder:ws-assistant', relativePaths: ['MEMORY.md'] }
      }
    ]
    for (const request of calls) {
      expect(
        () =>
          assertMayReadAssistant(
            request,
            context(otherBot),
            () => 'assistant',
            () => true
          ),
        request.method
      ).toThrow('fork_memory_not_shared')
      expect(
        () =>
          assertMayReadAssistant(
            request,
            context({ kind: 'unknown' }),
            () => 'assistant',
            () => true
          ),
        request.method
      ).toThrow('fork_memory_not_shared')
      expect(() =>
        assertMayReadAssistant(
          request,
          context('window'),
          () => 'assistant',
          () => true
        )
      ).not.toThrow()
      expect(() =>
        assertMayReadAssistant(
          request,
          context(itself),
          () => 'assistant',
          () => true
        )
      ).not.toThrow()
    }
    // Reading an image outside the assistant's home remains allowed.
    expect(() =>
      assertMayReadAssistant(
        {
          method: 'files.readChatImage',
          params: { worktree: 'id:folder:ws-builder', path: '/work/diagram.png' }
        },
        context(otherBot),
        () => 'assistant',
        () => true
      )
    ).not.toThrow()
  })
})
