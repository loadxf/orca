import { afterEach, describe, expect, it } from 'vitest'
import {
  captureStructuredSessionSurface,
  closeCapturedStructuredSession,
  type StructuredSessionSurfaceRuntime
} from './structured-agent-session-close'
import {
  HOST_TEST_LOCATION,
  HOST_TEST_SESSION as SESSION,
  HOST_TEST_THREAD as THREAD
} from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  createQueuedMessageTestRig,
  type QueuedMessageTestRig
} from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { eventually } from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

// Closing a chat's tab used to stop its agent unless a bot owned the chat; now no tab close stops
// one. The chat waits in the background, reopens with its output, and quit or Stop still end it.

// A host with no window draws no chat, so there is no presentation to retire.
const runtime: StructuredSessionSurfaceRuntime = {
  currentLocalStructuredSessionPresentation: () => null,
  captureStructuredAgentSessionPresentation: () => ({ raw: null, saved: [] }),
  retireStructuredAgentSessionTabFromSnapshot: () => true,
  removeCapturedStructuredSessionSavedTabs: () => {}
}

const ORDINARY = HOST_TEST_LOCATION
const BOT_HOME = { ...HOST_TEST_LOCATION, workspaceId: folderWorkspaceKey('home') }

let rig: QueuedMessageTestRig | null = null
afterEach(async () => {
  await rig?.dispose()
  rig = null
})

/** A chat with an open tab whose agent is mid-turn. */
async function busyChat(
  location = ORDINARY
): Promise<{ chat: QueuedMessageTestRig; turnId: string }> {
  const chat = await createQueuedMessageTestRig({ location })
  rig = chat
  await chat.store.setSessionTabVisibility(SESSION, true)
  const id = await chat.workingSend()
  await chat.settleAccepted(id, id)
  const turnId = `turn-${id}`
  // Ordinal 0 is the person's message the send was accepted as.
  agentSays(chat, turnId, 1, { kind: 'turn', turnId, state: 'running', userItemId: `orca:${id}` })
  await eventually(async () =>
    expect(await latestTurn(chat)).toEqual({ state: 'running', working: true })
  )
  return { chat, turnId }
}

function agentSays(
  chat: QueuedMessageTestRig,
  turnId: string,
  ordinal: number,
  body: Parameters<ReturnType<QueuedMessageTestRig['providerEvents']>['appendItem']>[1]
): void {
  chat.providerEvents().appendItem({ provider: 'codex', threadId: THREAD, turnId, ordinal }, body, {
    turnScope: { kind: 'thread' }
  })
  chat.providerEvents().publish()
}

async function latestTurn(chat: QueuedMessageTestRig) {
  const history = await chat.host.history({ sessionId: SESSION, direction: 'tail' })
  return history.ok
    ? { state: history.page.latestTurn?.turn.state, working: history.page.working }
    : null
}

async function assistantTexts(chat: QueuedMessageTestRig): Promise<string[]> {
  const history = await chat.host.history({ sessionId: SESSION, direction: 'tail' })
  if (!history.ok) {
    throw new Error('history refused')
  }
  return history.page.items.flatMap(({ body }) =>
    body.kind === 'message' && body.role === 'assistant'
      ? body.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : []))
      : []
  )
}

function closeTab(chat: QueuedMessageTestRig, options?: { cancelsLaunch: true }) {
  const surface = captureStructuredSessionSurface(chat.host, SESSION, runtime)
  return closeCapturedStructuredSession(chat.host, SESSION, 'user-close', surface, runtime, options)
}

describe("closing a busy chat's tab", () => {
  it.each([
    ['an ordinary workspace', ORDINARY],
    ["a bot's home", BOT_HOME]
  ])('in %s hides the chat and leaves its agent working', async (_where, location) => {
    const { chat } = await busyChat(location)
    expect(await closeTab(chat)).toBe(true)
    expect(chat.store.getSessionTabId(SESSION)).toBeNull()
    expect(chat.store.isSessionInBackground(SESSION)).toBe(true)
    expect(chat.host.reads.agentRunning(SESSION)).toBe(true)
    expect(await latestTurn(chat)).toEqual({ state: 'running', working: true })
    expect(chat.closeSession).not.toHaveBeenCalled()
  })

  it('reopens the same live chat with the output it wrote while hidden, once', async () => {
    const { chat, turnId } = await busyChat()
    const live = chat.host.collaboratorsForTests().sessions.get(SESSION)
    await closeTab(chat)
    agentSays(chat, turnId, 2, {
      kind: 'message',
      role: 'assistant',
      blocks: [{ type: 'text', text: 'written while hidden' }]
    })
    await chat.host.revealSession(SESSION)
    await chat.host.setSessionTabVisibility(SESSION, true)
    agentSays(chat, turnId, 3, {
      kind: 'message',
      role: 'assistant',
      blocks: [{ type: 'text', text: 'written after reopening' }]
    })
    await eventually(async () =>
      expect(await assistantTexts(chat)).toEqual([
        'written while hidden',
        'written after reopening'
      ])
    )
    expect(chat.store.getSessionTabId(SESSION)).not.toBeNull()
    expect(chat.store.isSessionInBackground(SESSION)).toBe(false)
    expect(chat.host.collaboratorsForTests().sessions.get(SESSION)).toBe(live)
    expect(chat.host.collaboratorsForTests().sessions.size).toBe(1)
    expect(chat.starts).toHaveBeenCalledTimes(1)
    expect(chat.dispatch).toHaveBeenCalledTimes(1)
  })

  it("still stops a hidden chat's turn on Stop", async () => {
    const { chat } = await busyChat()
    await closeTab(chat)
    expect(await chat.stop()).toMatchObject({ ok: true })
    expect(chat.cancelTurn).toHaveBeenCalled()
  })

  it('still stops a hidden chat when Orca quits', async () => {
    const { chat } = await busyChat()
    await closeTab(chat)
    await chat.host.flushAllStreamedEvents()
    expect(chat.host.reads.agentRunning(SESSION)).toBe(false)
    expect(chat.closeSession).toHaveBeenCalled()
  })

  it('stops the agent of a launch cancelled before it was created', async () => {
    const { chat } = await busyChat()
    await closeTab(chat, { cancelsLaunch: true })
    expect(chat.store.isSessionInBackground(SESSION)).toBe(false)
    await eventually(() => expect(chat.host.reads.agentRunning(SESSION)).toBe(false))
  })
})
