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
import { setStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import {
  refusingStructuredAgentSessionCreatesClosedFirst,
  resetStructuredAgentSessionClosesBeforeCreateForTests
} from '../../rpc/methods/structured-sessions/creation/structured-agent-session-close-before-create'
import { call } from '../../rpc/methods/structured-sessions/protocol/structured-agent-session-rpc.test-fixture'
import { STRUCTURED_CLIENT } from '../../rpc/methods/structured-sessions/protocol/structured-agent-session-rpc-client.test-fixture'
import type { RpcContext } from '../../rpc/core'
import type { OrcaRuntimeService } from '../../orca-runtime'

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

// A launch's tab can close while its create's reply is still on the way, after the host already
// made the chat and started its turn. That close is a person dismissing the tab, not a cancel.
describe("closing a chat's tab before its create answers", () => {
  afterEach(() => {
    setStructuredAgentSessionHost(null)
    resetStructuredAgentSessionClosesBeforeCreateForTests()
  })

  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the create wrapper reads only `ctx.runtime`'s surface members, which `runtime` supplies.
  const createContext = { runtime } as unknown as RpcContext

  /** A create whose reply waits on `answer`, after its host made the chat and started its turn. */
  function delayedCreate() {
    const answer = Promise.withResolvers<void>()
    const made = Promise.withResolvers<Awaited<ReturnType<typeof busyChat>>>()
    const create = refusingStructuredAgentSessionCreatesClosedFirst<
      { envelope: { sessionId: string } },
      { ok: true }
    >(async (_params, _ctx, capture) => {
      const busy = await busyChat()
      setStructuredAgentSessionHost(busy.chat.host)
      const surface = captureStructuredSessionSurface(busy.chat.host, SESSION, runtime)
      if (surface) {
        capture?.(surface)
      }
      made.resolve(busy)
      await answer.promise
      return { ok: true }
    })
    return {
      reply: create({ envelope: { sessionId: SESSION } }, createContext),
      answer,
      made: made.promise
    }
  }

  const closeRpc = (params: Record<string, unknown>) =>
    call('agentSession.close', { sessionId: SESSION, ...params }, STRUCTURED_CLIENT)

  /** The history row's reopen: main shows the chat's tab again, as the real publication does. */
  function reopenFromHistory(chat: QueuedMessageTestRig) {
    const publishStructuredAgentSessionTab: OrcaRuntimeService['publishStructuredAgentSessionTab'] =
      async (input) => {
        await chat.host.setSessionTabVisibility(input.sessionId, true)
        input.capture?.({
          tableId: chat.host.getSessionTabId(input.sessionId),
          presentation: { raw: null, saved: [] }
        })
      }
    return call('agentSession.reveal', { sessionId: SESSION }, STRUCTURED_CLIENT, {
      publishStructuredAgentSessionTab,
      markBotThreadSeen: () => {}
    })
  }

  it('hides the chat it made, keeps its turn working, and reopens that same chat', async () => {
    const { reply, answer, made } = delayedCreate()
    const { chat, turnId } = await made
    const live = chat.host.collaboratorsForTests().sessions.get(SESSION)

    expect(await closeRpc({ dismiss: true })).toMatchObject({ ok: true, result: { ok: true } })
    answer.resolve()
    expect(await reply).toEqual({ ok: true })

    expect(chat.store.getSessionTabId(SESSION)).toBeNull()
    expect(chat.store.isSessionInBackground(SESSION)).toBe(true)
    expect(chat.host.reads.agentRunning(SESSION)).toBe(true)
    expect(await latestTurn(chat)).toEqual({ state: 'running', working: true })
    expect(chat.closeSession).not.toHaveBeenCalled()

    agentSays(chat, turnId, 2, {
      kind: 'message',
      role: 'assistant',
      blocks: [{ type: 'text', text: 'written while hidden' }]
    })
    expect(await reopenFromHistory(chat)).toMatchObject({
      ok: true,
      result: { ok: true, sessionId: SESSION }
    })
    expect(chat.store.getSessionTabId(SESSION)).not.toBeNull()
    expect(chat.store.isSessionInBackground(SESSION)).toBe(false)
    await eventually(async () =>
      expect(await assistantTexts(chat)).toEqual(['written while hidden'])
    )
    expect(await latestTurn(chat)).toEqual({ state: 'running', working: true })
    expect(chat.host.collaboratorsForTests().sessions.get(SESSION)).toBe(live)
    expect(chat.host.collaboratorsForTests().sessions.size).toBe(1)
    expect(chat.starts).toHaveBeenCalledTimes(1)
    expect(chat.dispatch).toHaveBeenCalledTimes(1)
  })

  it('lands a chat whose tab closed before its create was sent in the background', async () => {
    // No host and no chat yet: main only remembers the close for the create to come.
    expect(await closeRpc({ dismiss: true })).toMatchObject({ ok: true, result: { ok: true } })
    const { reply, answer, made } = delayedCreate()
    answer.resolve()
    expect(await reply).toEqual({ ok: true })
    const { chat } = await made
    expect(chat.store.getSessionTabId(SESSION)).toBeNull()
    expect(chat.store.isSessionInBackground(SESSION)).toBe(true)
    expect(chat.host.reads.agentRunning(SESSION)).toBe(true)
    expect(chat.closeSession).not.toHaveBeenCalled()
  })

  it('still stops the chat on a close that cancels its launch', async () => {
    const { reply, answer, made } = delayedCreate()
    const { chat } = await made
    expect(await closeRpc({})).toMatchObject({ ok: true, result: { ok: true } })
    answer.resolve()
    await reply
    await eventually(() => expect(chat.host.reads.agentRunning(SESSION)).toBe(false))
    expect(chat.store.isSessionInBackground(SESSION)).toBe(false)
  })
})
