import { expect, it } from 'vitest'
import { queueAsk } from './assistant-ask-store'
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
