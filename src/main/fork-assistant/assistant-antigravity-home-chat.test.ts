import { expect, it, vi } from 'vitest'
import { botCreateOfferOf } from '../../shared/bots/bot-proposal'
import { hostTestOperationId } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { QUEUED_RIG_CALLER } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import { testState } from '../persistence/persistence-test-harness'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import { assistantChatTainted } from './assistant-always-allow'
import {
  OUTSIDE,
  WILLY,
  WILLY_ID,
  assistantAskIpc,
  call,
  runtime,
  store,
  tokens
} from './assistant-owner-chat-rpc.test-fixture'
import { waitingAsks } from './assistant-ask-store'
import {
  THREAD,
  PROMPT,
  PHONE,
  antigravityWilly,
  openAntigravityHome
} from './assistant-antigravity-owner-chat.test-fixture'

it('resumes the actual Antigravity adapter for queued owner turns and revokes the prior tool credential', async () => {
  const chat = await openAntigravityHome()
  try {
    const firstOwnerChild = chat.children.length
    const add = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
      id: 'agi-project',
      kind: 'folder',
      path: testState.dir,
      addedAt: 1,
      displayName: 'Project',
      badgeColor: ''
    })
    const repo = (token: string) =>
      call('repo.add', { path: testState.dir, kind: 'folder' }, WILLY, undefined, WILLY, token)
    const firstId = await chat.send()
    const first = await chat.opened(firstOwnerChild, firstId)
    await expect(repo(first.token)).resolves.toMatchObject({
      ok: true,
      result: { repo: { id: 'agi-project' } }
    })
    const draft = await chat.send(PHONE, true)
    expect(await chat.rig.drafts()).toContainEqual({ messageId: draft, state: 'waiting' })
    expect(chat.children).toHaveLength(firstOwnerChild + 1)
    const queuedAt = performance.now()
    first.finish()
    await eventually(async () =>
      expect((await chat.rig.handoff(draft))?.dispatchState).toBe('accepted')
    )
    const second = await chat.opened(firstOwnerChild + 1, await chat.rig.handoffId(draft))
    const replacementMs = performance.now() - queuedAt
    expect(first.child.exited).toBe(true)
    expect(
      second.child.agent.frames.find((frame) => frame.method === 'session/resume')?.params
    ).toMatchObject({ sessionId: THREAD })
    await expect(repo(first.token)).resolves.toMatchObject({
      ok: false,
      error: { message: /fork_caller_token_required/ }
    })
    await expect(repo(second.token)).resolves.toMatchObject({ ok: true })
    expect(add).toHaveBeenCalledTimes(2)
    tokens.set(WILLY, second.token)
    await expect(
      call(
        'bots.createOffer',
        { callerSessionId: WILLY, name: 'Agy reviewer', purpose: 'Review project work' },
        WILLY
      )
    ).resolves.toMatchObject({ ok: true, result: { offered: true } })
    const page = await chat.rig.host.history({ sessionId: WILLY, direction: 'tail' })
    expect(
      page.ok && page.page.items.map(({ body }) => botCreateOfferOf(body)).filter(Boolean)
    ).toMatchObject([{ botId: WILLY_ID, proposal: { name: 'Agy reviewer' } }])
    await expect(
      call('bots.update', { botId: WILLY_ID, updates: { permissionMode: 'ask' } }, WILLY)
    ).resolves.toMatchObject({ ok: true, result: { heldForOwner: { askId: expect.any(String) } } })
    expect(waitingAsks(store)).toHaveLength(1)
    const update = vi.spyOn(runtime.bots, 'update').mockResolvedValue(antigravityWilly)
    const approve = assistantAskIpc()
    const ask = waitingAsks(store)[0]!
    const review = { id: ask.id, version: ask.fingerprint }
    await expect(approve('approveAsk', false, review)).resolves.toMatchObject({ ok: false })
    expect(update).not.toHaveBeenCalled()
    await expect(approve('approveAsk', true, review)).resolves.toEqual({ ok: true })
    expect(update).toHaveBeenCalledExactlyOnceWith(WILLY_ID, { permissionMode: 'ask' })
    await expect(
      call('bots.update', { botId: WILLY_ID, updates: { permissionMode: 'auto' } }, WILLY)
    ).resolves.toMatchObject({ ok: true, result: { heldForOwner: { askId: expect.any(String) } } })
    const declined = waitingAsks(store)[0]!
    expect(approve('declineAsk', true, { id: declined.id })).toEqual({ ok: true })
    await expect(approve('approveAsk', true, { id: declined.id })).resolves.toMatchObject({
      ok: false
    })
    expect(update).toHaveBeenCalledTimes(1)

    vi.spyOn(runtime, 'showManagedTerminalWorkspace').mockRejectedValue(
      new Error('isolated local workspace lookup')
    )
    vi.spyOn(runtime, 'resolveOrchestrationWorkerServer').mockRejectedValue(
      new OrchestrationError('host_unavailable', 'isolated paired workspace lookup')
    )
    await expect(
      call(
        'orchestration.workerStart',
        { spec: 'Review', worktree: 'id:local', agent: 'claude' },
        WILLY,
        undefined,
        WILLY
      )
    ).resolves.toMatchObject({ ok: false, error: { message: /isolated local workspace lookup/ } })
    await expect(
      call(
        'orchestration.workerStart',
        { spec: 'Review', on: 'pair', worktree: 'id:remote', agent: 'claude' },
        WILLY,
        undefined,
        WILLY
      )
    ).resolves.toMatchObject({ ok: false, error: { message: /isolated paired workspace lookup/ } })
    await expect(
      call('repo.add', { path: testState.dir, kind: 'folder' }, OUTSIDE)
    ).resolves.toMatchObject({ ok: false, error: { message: /assistant_outside_chat/ } })

    second.finish()
    await eventually(async () =>
      expect((await chat.rig.host.currentWork(WILLY))?.working()).toBe(false)
    )
    const eventAt = performance.now()
    const outside = chat.rig.send('A connector event', undefined, {
      internal: true,
      from: { kind: 'agent', senders: [], orchestration: null },
      fence: chat.rig.store.requireWritableRecord(WILLY).lease.runtimeFence
    })
    await expect(outside.result).resolves.toMatchObject({ ok: true })
    const event = await chat.opened(firstOwnerChild + 1, outside.id)
    const reuseMs = performance.now() - eventAt
    expect(chat.children).toHaveLength(firstOwnerChild + 2)
    await expect(repo(event.token)).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    event.finish()
    await eventually(async () =>
      expect((await chat.rig.host.currentWork(WILLY))?.working()).toBe(false)
    )
    const third = await chat.opened(firstOwnerChild + 2, await chat.send())
    await expect(repo(third.token)).resolves.toMatchObject({ ok: true })
    third.child.agent.notify('session/update', {
      sessionId: THREAD,
      update: {
        sessionUpdate: 'tool_call',
        toolCallId: 'fetch-document',
        title: 'Fetch document',
        kind: 'fetch',
        status: 'in_progress'
      }
    })
    await eventually(() => expect(assistantChatTainted(WILLY, store)).toBe(true))
    await expect(repo(third.token)).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    third.finish()
    console.info('Isolated Antigravity fixture dispatch timing', { replacementMs, reuseMs })
  } finally {
    await chat.close()
  }
})

it('recovers an owner-authenticated Antigravity draft from disk and hands it over once', async () => {
  const chat = await openAntigravityHome()
  try {
    const older = chat.children.length
    const first = await chat.opened(older, await chat.send())
    const draft = await chat.send(PHONE, true)
    const receipt = await chat.rig.store.readCommandReceipt({ kind: 'global' }, draft)
    expect(receipt).toMatchObject({
      verdict: 'readable',
      receipt: {
        result: {
          kind: 'queued-draft',
          messageId: draft,
          ownerInputFingerprint: expect.any(String)
        }
      }
    })
    await chat.restart()
    expect(await chat.rig.drafts()).toEqual([
      expect.objectContaining({ messageId: draft, state: 'waiting' })
    ])
    const command = chat.rig.envelope(
      { messageId: draft },
      'agentSession.queuedMessageSend',
      hostTestOperationId()
    )
    const send = chat.rig.host.queuedMessageSend(QUEUED_RIG_CALLER, {
      envelope: {
        ...command,
        expectedRuntimeFence: chat.rig.store.requireWritableRecord(WILLY).lease.runtimeFence
      },
      messageId: draft
    })
    await expect(send).resolves.toMatchObject({ ok: true })
    await eventually(async () =>
      expect((await chat.rig.handoff(draft))?.dispatchState).toBe('accepted')
    )
    const handed = await chat.rig.handoffId(draft)
    const current = await chat.opened(older + 1, handed)
    expect(first.child.exited).toBe(true)
    const repo = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
      id: 'recovered-project',
      kind: 'folder',
      path: testState.dir,
      addedAt: 1,
      displayName: 'Project',
      badgeColor: ''
    })
    await expect(
      call(
        'repo.add',
        { path: testState.dir, kind: 'folder' },
        WILLY,
        undefined,
        WILLY,
        current.token
      )
    ).resolves.toMatchObject({ ok: true })
    expect(repo).toHaveBeenCalledTimes(1)
    const journal = await chat.rig.host.journalReads(WILLY)
    expect((await journal.input({ kind: 'linked-to', messageId: draft })).submissions).toHaveLength(
      1
    )
    expect(current.child.agent.frames.filter((frame) => frame.method === PROMPT)).toHaveLength(1)
    current.finish()
  } finally {
    await chat.close()
  }
})
