import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../shared/bot-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { publishBots, setBotHostListing } from '@/lib/bot-catalog-snapshot'

const mocks = vi.hoisted(() => ({
  callRuntimeRpc: vi.fn(),
  openBotSession: vi.fn(),
  activateAiVaultStructuredSession: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn()
}))

vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({
  callRuntimeRpc: mocks.callRuntimeRpc
}))
vi.mock('@/components/bots/bot-session-open', () => ({
  openBotSession: mocks.openBotSession
}))
vi.mock('@/lib/agent-session/open/activate-ai-vault-structured-session', () => ({
  activateAiVaultStructuredSession: mocks.activateAiVaultStructuredSession
}))
vi.mock('sonner', () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError
  }
}))

import { tryHandleForkChatNlCommand } from './fork-chat-nl-dispatch'

const REMOTE_ENV_ID = 'env-remote-1'
const REMOTE_HOST_ID = toRuntimeExecutionHostId(REMOTE_ENV_ID)

function makeBot(id: string, name: string, folderWorkspaceId: string): Bot {
  return {
    id,
    name,
    hostId: LOCAL_EXECUTION_HOST_ID,
    folder: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    folderWorkspaceId,
    agent: 'claude',
    avatar: null,
    paused: false,
    notifications: {
      needsPermission: true,
      taskComplete: true,
      couldNotFinish: true
    },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: null,
    createdAt: 1,
    updatedAt: 1
  }
}

describe('tryHandleForkChatNlCommand host scoping', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setBotHostListing({
      hosts: [
        { hostId: LOCAL_EXECUTION_HOST_ID, state: 'live' },
        { hostId: REMOTE_HOST_ID, state: 'live' }
      ],
      updateNeeded: []
    })
    publishBots(
      [
        makeBot('shared-id', 'LocalTom', 'ws-local-tom'),
        makeBot('local-only', 'LocalOnly', 'ws-local-only')
      ],
      undefined,
      LOCAL_EXECUTION_HOST_ID
    )
    publishBots([makeBot('shared-id', 'RemoteTom', 'ws-remote-tom')], undefined, REMOTE_HOST_ID)
  })

  afterEach(() => {
    publishBots([], undefined, LOCAL_EXECUTION_HOST_ID)
    publishBots([], undefined, REMOTE_HOST_ID)
    setBotHostListing({
      hosts: [{ hostId: LOCAL_EXECUTION_HOST_ID, state: 'live' }],
      updateNeeded: []
    })
  })

  it('opens the remote host bot (not a colliding local bot) after a remote NL handoff', async () => {
    mocks.callRuntimeRpc.mockResolvedValue({
      kind: 'handedOff',
      botId: 'shared-id',
      botName: 'RemoteTom',
      sessionId: 'remote-session-2'
    })

    const handled = await tryHandleForkChatNlCommand({
      text: 'handoff to RemoteTom',
      sessionId: 'remote-session-1',
      target: { kind: 'environment', environmentId: REMOTE_ENV_ID }
    })

    expect(handled).toBe(true)
    expect(mocks.openBotSession).toHaveBeenCalledTimes(1)
    const [openedBot, openedSessionId] = mocks.openBotSession.mock.calls[0]!
    expect(openedSessionId).toBe('remote-session-2')
    expect(openedBot.hostId).toBe(REMOTE_HOST_ID)
    expect(openedBot.folderWorkspaceId).toBe('ws-remote-tom')
  })

  it('does not open a local bot when a remote handoff botId is absent on the remote host', async () => {
    mocks.callRuntimeRpc.mockResolvedValue({
      kind: 'handedOff',
      botId: 'local-only',
      botName: 'Ghost',
      sessionId: 'remote-session-3'
    })

    const handled = await tryHandleForkChatNlCommand({
      text: 'handoff to Ghost',
      sessionId: 'remote-session-1',
      target: { kind: 'environment', environmentId: REMOTE_ENV_ID }
    })

    expect(handled).toBe(true)
    expect(mocks.openBotSession).not.toHaveBeenCalled()
  })

  it('still opens the local host bot for local NL handoffs', async () => {
    mocks.callRuntimeRpc.mockResolvedValue({
      kind: 'handedOff',
      botId: 'shared-id',
      botName: 'LocalTom',
      sessionId: 'local-session-2'
    })

    const handled = await tryHandleForkChatNlCommand({
      text: 'handoff to LocalTom',
      sessionId: 'local-session-1',
      target: { kind: 'local' }
    })

    expect(handled).toBe(true)
    expect(mocks.openBotSession).toHaveBeenCalledTimes(1)
    const [openedBot, openedSessionId] = mocks.openBotSession.mock.calls[0]!
    expect(openedSessionId).toBe('local-session-2')
    expect(openedBot.hostId).toBe(LOCAL_EXECUTION_HOST_ID)
    expect(openedBot.folderWorkspaceId).toBe('ws-local-tom')
  })
})
