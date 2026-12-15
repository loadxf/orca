import { expect, it } from 'vitest'
import { claimAsk, finishAsk, queueAsk, readAsks } from './assistant-ask-store'
import { onForkBotsChanged } from '../fork-bots/fork-bots-changed'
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
  expect(invoke('declineAsk', true, { id: outside.id, scope: scopeFor(OUTSIDE) })).toEqual({
    ok: true
  })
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
