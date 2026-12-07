// The assistant starts worker chats in its own home and coordinates them, yet makes no workspace,
// launches no agent, dispatches no task and types into no other agent.
import { describe, expect, it, vi } from 'vitest'
import { setForkCaller, type ForkCaller } from '../fork-bots/fork-caller'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { LOCAL_CLI_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { markAssistant } from './assistant-mark'
import { ASSISTANT_NOT_CODING, assertAssistantNotCoding } from './assistant-not-coding'
import {
  ASSISTANT_WORKER_HOME_ONLY,
  assertAssistantWorkerPlacement,
  followsUpOwnWorkerChat
} from './assistant-worker-fence'

const store = ForkStore.inMemory()
markAssistant(store, 'assistant')
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

const assistant: ForkCaller = { kind: 'bot', botId: 'assistant', sessionId: 'a', agent: false }
const builder: ForkCaller = { kind: 'bot', botId: 'builder', sessionId: 'b', agent: false }

function call(caller: ForkCaller, method: string, params: unknown = {}) {
  const context = { caller: LOCAL_CLI_RPC_CALLER }
  setForkCaller(context, caller)
  return () => assertAssistantNotCoding({ method, params }, context)
}

describe('the assistant is not a coding agent', () => {
  it('starts worker chats in its home and coordinates them', () => {
    expect(
      call(assistant, 'orchestration.workerStart', { from: 'x', agent: 'codex' })
    ).not.toThrow()
    expect(call(assistant, 'orchestration.workerStart', { worktree: 'current' })).not.toThrow()
    expect(call(assistant, 'orchestration.send')).not.toThrow()
    expect(call(assistant, 'orchestration.workerKeepOpen')).not.toThrow()
  })

  it('starts no worker in a new workspace, another pane or a paired server', () => {
    for (const params of [
      { worktree: 'new-child', repo: 'orca' },
      { worktree: 'new-top-level' },
      { terminal: 'term_1' },
      { on: 'server' }
    ]) {
      expect(call(assistant, 'orchestration.workerStart', params)).toThrow(
        ASSISTANT_WORKER_HOME_ONLY
      )
    }
    expect(call(builder, 'orchestration.workerStart', { worktree: 'new-child' })).not.toThrow()
  })

  it('keeps its worker in its home, as a chat, wherever the start resolved', () => {
    const home = 'folder:willy-home'
    const chat = { createsWorktree: false, mode: 'structured' as const, workspaceId: home }
    const place = (start: Partial<Parameters<typeof assertAssistantWorkerPlacement>[1]>) => () =>
      assertAssistantWorkerPlacement(home, { ...chat, ...start })
    expect(place({})).not.toThrow()
    for (const start of [
      { workspaceId: 'repo-1::B:/orca' },
      { workspaceId: 'folder:foreman-home' },
      { workspaceId: undefined, createsWorktree: true },
      { mode: 'terminal' as const },
      { terminal: 'term_1' }
    ]) {
      expect(place(start)).toThrow(ASSISTANT_WORKER_HOME_ONLY)
    }
    expect(() => assertAssistantWorkerPlacement('', chat)).toThrow(ASSISTANT_WORKER_HOME_ONLY)
    // Orca's follow-up into the assistant's own kept-open worker chat reads as a reused pane.
    const followUp = { terminal: 'structworker_1', mode: 'terminal' as const, ownWorkerChat: true }
    expect(place(followUp)).not.toThrow()
    expect(place({ ...followUp, workspaceId: 'repo-1::B:/orca' })).toThrow(
      ASSISTANT_WORKER_HOME_ONLY
    )
    expect(place({ ...followUp, ownWorkerChat: false })).toThrow(ASSISTANT_WORKER_HOME_ONLY)
    expect(() =>
      assertAssistantWorkerPlacement(null, {
        ...chat,
        workspaceId: 'repo-1::B:/orca',
        mode: 'terminal'
      })
    ).not.toThrow()
  })

  it('still makes no workspace, launches no agent and types into no other agent', () => {
    for (const method of [
      'worktree.create',
      'folderWorkspace.create',
      'repo.add',
      'agent.launch',
      'agent.launchReplay',
      'agentSession.create',
      'terminal.createAgentSession',
      'terminal.ensureAgentSession',
      'orchestration.federationAttachStart',
      'terminal.split',
      'agentTeams.prepareLaunch',
      'agentTeams.tmuxCompat',
      'orchestration.dispatch',
      'orchestration.run',
      'terminal.create',
      'terminal.send',
      'orchestration.workerTerminalUserInput'
    ]) {
      expect(call(assistant, method)).toThrow(ASSISTANT_NOT_CODING)
    }
    expect(call(assistant, 'agent.send', { id: 'another-chat' })).toThrow(ASSISTANT_NOT_CODING)
    for (const method of [
      'agentSession.send',
      'agentSession.sendRecorded',
      'agentSession.conversationCommand',
      'agentSession.queuedMessageSend',
      'agentSession.queuedMessagesResume',
      'agentSession.respondToApproval',
      'agentSession.threadGoal',
      'agentSession.restartContinue'
    ]) {
      expect(call(assistant, method, { sessionId: 'another-chat' })).toThrow(ASSISTANT_NOT_CODING)
      expect(call(assistant, method, { envelope: { sessionId: 'x' } })).toThrow(
        ASSISTANT_NOT_CODING
      )
    }
    // Naming no chat means every chat.
    expect(call(assistant, 'agentSession.restartContinue', {})).toThrow(ASSISTANT_NOT_CODING)
    expect(call(builder, 'bots.takeOver', { botId: 'assistant' })).toThrow(ASSISTANT_NOT_CODING)
  })

  it('leaves other bots alone', () => {
    expect(call(builder, 'worktree.create')).not.toThrow()
  })

  it('reuses a pane only for a follow-up Orca placed', () => {
    const startedFor = () => true
    // A caller's --terminal is no follow-up, and a plain pane is no worker chat.
    expect(followsUpOwnWorkerChat(undefined, 'structworker_1', startedFor)).toBe(false)
    expect(followsUpOwnWorkerChat('dispatch-1', 'term_1', startedFor)).toBe(false)
    expect(followsUpOwnWorkerChat('dispatch-1', 'structworker_1', startedFor)).toBe(true)
    // Another's worker: its line starts at a chat that is not the assistant's.
    const othersLine = (_: string, isChat: (sessionId: string) => boolean) => isChat('builder-chat')
    expect(followsUpOwnWorkerChat('dispatch-1', 'structworker_1', othersLine)).toBe(false)
  })
})
