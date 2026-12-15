import { expect, it } from 'vitest'
import { claimAsk, finishAsk, queueAsk, readAsks } from './assistant-ask-store'
import { onForkBotsChanged } from '../fork-bots/fork-bots-changed'
import { getActiveForkStore, loadActiveForkStore } from '../fork-store/fork-store'
import {
  assistantAskIpc,
  FOREMAN,
  FOREMAN_ID,
  OUTSIDE,
  store,
  WILLY,
  WILLY_ID
} from './assistant-owner-chat-rpc.test-fixture'

it('scopes identical asks and keeps unbound legacy drafts from sending', async () => {
  const invoke = assistantAskIpc()
  const add = (botId: string, sessionId: string) =>
    queueAsk(
      {
        method: 'bots.update',
        kind: 'change-bot',
        summary: 'Change the assistant name',
        params: { botId: WILLY_ID, updates: { name: 'Approved name' } },
        chatSessionId: sessionId,
        origin: { hostId: 'local', botId, sessionId }
      },
      store
    ).ask
  const home = add(WILLY_ID, WILLY)
  const outside = add(WILLY_ID, OUTSIDE)
  const otherBot = add(FOREMAN_ID, FOREMAN)
  const scopeFor = (sessionId: string) => ({ hostId: 'local', sessionId })
  for (const [sessionId, ask] of [
    [WILLY, home],
    [OUTSIDE, outside],
    [FOREMAN, otherBot]
  ] as const) {
    expect(await invoke('listAsks', true, scopeFor(sessionId))).toMatchObject([{ id: ask.id }])
  }
  expect(await invoke('listAsks', true, { ...scopeFor(OUTSIDE), botId: WILLY_ID })).toEqual([])
  await expect(
    invoke('approveAsk', true, { id: outside.id, scope: scopeFor(OUTSIDE), version: 'stale' })
  ).resolves.toMatchObject({ ok: false })
  expect(invoke('declineAsk', true, { id: home.id, scope: scopeFor(OUTSIDE) })).toMatchObject({
    ok: false
  })
  const decline = { id: outside.id, scope: scopeFor(OUTSIDE), version: outside.fingerprint }
  expect(invoke('declineAsk', true, { ...decline, version: 'stale' })).toMatchObject({ ok: false })
  expect(await invoke('listAsks', true, decline.scope)).toMatchObject([
    { id: outside.id, status: 'waiting' }
  ])
  expect(invoke('declineAsk', true, decline)).toEqual({ ok: true })
  expect(await invoke('listAsks', true, scopeFor(FOREMAN))).toEqual([])
  const legacy = queueAsk(
    {
      method: 'assistant.outsideReply',
      kind: 'send-outside',
      summary: 'Old reply draft',
      params: { kind: 'thread', sessionId: OUTSIDE, text: 'An old reply' },
      chatSessionId: WILLY
    },
    store
  ).ask
  const homeScope = { hostId: 'local', botId: WILLY_ID }
  expect(await invoke('listAsks', true, scopeFor(OUTSIDE))).toEqual([])
  expect(await invoke('listAsks', true, homeScope)).toMatchObject([
    { id: legacy.id, approvalUnavailable: expect.stringContaining('Check the original') }
  ])
  await expect(
    invoke('approveAsk', true, { id: legacy.id, scope: homeScope, version: legacy.fingerprint })
  ).resolves.toMatchObject({
    ok: false
  })
  expect(invoke('declineAsk', true, { id: legacy.id, scope: homeScope })).toEqual({ ok: true })
})

it('marks only the exact interrupted request checked from the trusted owner scope', async () => {
  const invoke = assistantAskIpc()
  const add = (sessionId: string, botId: string) =>
    queueAsk(
      {
        method: 'test.send',
        kind: 'send-outside',
        summary: 'Review the pickup note',
        params: { destination: 'dispatch' },
        chatSessionId: sessionId,
        origin: { hostId: 'local', botId, sessionId }
      },
      store
    ).ask
  const a = add(OUTSIDE, WILLY_ID)
  const duplicate = add(WILLY, WILLY_ID)
  const other = add(FOREMAN, FOREMAN_ID)
  const scope = { hostId: 'local', sessionId: OUTSIDE }
  const input = { id: a.id, version: a.fingerprint, scope }
  expect(claimAsk(a.id, 'approve', store)?.status).toBe('running')
  expect(await invoke('markAskChecked', true, input)).toMatchObject({ ok: false })
  expect(claimAsk(duplicate.id, 'decline', store)?.status).toBe('declined')
  expect(readAsks(store).find(({ id }) => id === a.id)?.status).toBe('running')
  finishAsk(a.id, 'interrupted', 'Unknown effect', store, false)
  expect(await invoke('listAsks', true, scope)).toMatchObject([{ id: a.id, status: 'interrupted' }])
  for (const invalid of [
    { ...input, version: 'stale' },
    { ...input, scope: { hostId: 'paired', sessionId: OUTSIDE } },
    { ...input, scope: { hostId: 'local', sessionId: WILLY } },
    { ...input, scope: { hostId: 'local', botId: FOREMAN_ID } }
  ]) {
    expect(await invoke('markAskChecked', true, invalid)).toMatchObject({ ok: false })
  }
  expect(await invoke('markAskChecked', false, input)).toMatchObject({ ok: false })
  expect(await invoke('markAskChecked', true, input, false)).toMatchObject({ ok: false })
  let changes = 0
  const stop = onForkBotsChanged(() => changes++)
  try {
    const results = await Promise.all([
      invoke('markAskChecked', true, input),
      invoke('markAskChecked', true, input)
    ])
    expect(
      results.filter(
        (answer: unknown) => answer && typeof answer === 'object' && 'ok' in answer && answer.ok
      )
    ).toHaveLength(1)
    expect(changes).toBe(1)
  } finally {
    stop()
  }
  expect(await invoke('listAsks', true, scope)).toEqual([])
  expect(readAsks(store).find(({ id }) => id === other.id)?.status).toBe('stale')
})

it.each(['test.send', 'assistant.outsideReply'])(
  'recovers an originless %s interruption after restart only in the assistant Home scope',
  async (method) => {
    const invoke = assistantAskIpc()
    const request = {
      method,
      kind: 'send-outside',
      summary: 'Review the pickup note',
      params: { destination: 'dispatch' },
      chatSessionId: OUTSIDE
    }
    const legacy = queueAsk(request, store).ask
    const sibling = queueAsk(
      { ...request, origin: { hostId: 'local', botId: WILLY_ID, sessionId: OUTSIDE } },
      store
    ).ask
    const scope = { hostId: 'local', botId: WILLY_ID }
    const check = { id: legacy.id, version: legacy.fingerprint, scope }
    expect(claimAsk(legacy.id, 'approve', store)?.status).toBe('running')
    expect(await invoke('markAskChecked', true, check)).toMatchObject({ ok: false })
    await store.flush()
    await loadActiveForkStore('assistant-owner-rpc-fixture')
    const reopened = getActiveForkStore()
    expect(reopened).not.toBe(store)
    expect(await invoke('listAsks', true, scope)).toContainEqual(
      expect.objectContaining({ id: legacy.id, status: 'interrupted' })
    )
    expect(await invoke('listAsks', true, { hostId: 'local', sessionId: OUTSIDE })).toMatchObject([
      { id: sibling.id, status: 'waiting' }
    ])
    for (const wrongScope of [
      { hostId: 'local', sessionId: OUTSIDE },
      { hostId: 'local', sessionId: WILLY },
      { hostId: 'local', botId: FOREMAN_ID },
      { hostId: 'peer', botId: WILLY_ID }
    ]) {
      expect(await invoke('listAsks', true, wrongScope)).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: legacy.id })])
      )
      expect(await invoke('markAskChecked', true, { ...check, scope: wrongScope })).toMatchObject({
        ok: false
      })
    }
    for (const invalid of [
      { ...check, id: sibling.id },
      { ...check, version: 'stale' }
    ]) {
      expect(await invoke('markAskChecked', true, invalid)).toMatchObject({ ok: false })
    }
    expect(await invoke('markAskChecked', false, check)).toMatchObject({ ok: false })
    expect(await invoke('markAskChecked', true, check, false)).toMatchObject({ ok: false })
    expect(await invoke('markAskChecked', true, check)).toEqual({ ok: true })
    expect(await invoke('markAskChecked', true, check)).toMatchObject({ ok: false })
    await loadActiveForkStore('assistant-owner-rpc-fixture')
    const checked = getActiveForkStore()
    expect(readAsks(checked)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: legacy.id, status: 'checked' }),
        expect.objectContaining({ id: sibling.id, status: 'stale' })
      ])
    )
    expect(readAsks(checked).find(({ id }) => id === legacy.id)?.origin).toBeUndefined()
    expect(claimAsk(sibling.id, 'approve', checked)).toBeNull()
    const fresh = queueAsk(request, checked)
    expect(fresh).toMatchObject({ repeat: null, ask: { status: 'waiting' } })
    const freshReview = { id: fresh.ask.id, version: fresh.ask.fingerprint, scope }
    if (method === 'assistant.outsideReply') {
      expect(await invoke('approveAsk', true, freshReview)).toMatchObject({ ok: false })
    }
    expect(invoke('declineAsk', true, freshReview)).toEqual({ ok: true })
    await checked.flush()
  }
)
