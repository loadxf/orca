import { expect, it, vi } from 'vitest'
import {
  ASSISTANT_ASK_STALE_MS,
  type AssistantAskOrigin
} from '../../shared/fork-assistant/assistant-asks'
import { markYourDevice } from '../fork-pairing/your-device-marks'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import { claimAsk, finishAsk, queueAsk } from './assistant-ask-store'
import { assistantAskIpc, OUTSIDE, store, WILLY_ID } from './assistant-owner-chat-rpc.test-fixture'
import { openPhoneReviewFixture } from './assistant-phone-review.test-fixture'

const origin = { hostId: 'local' as const, botId: WILLY_ID, sessionId: OUTSIDE }

it('lights the owner phone cue only for waiting reviews the desktop can show', async () => {
  const { read } = openPhoneReviewFixture()
  const invoke = assistantAskIpc()
  const scope = { hostId: 'local', botId: WILLY_ID }
  const add = (method: string, params: unknown, askOrigin?: AssistantAskOrigin) =>
    queueAsk(
      { method, kind: 'edit', summary: method, params, chatSessionId: OUTSIDE, origin: askOrigin },
      store
    ).ask

  add('bots.fork.proposeSoul', { botId: WILLY_ID, soul: 'Legacy draft', reason: 'Review' })
  add(
    'bots.fork.proposeDelegationControl',
    { change: { action: 'setEnabled', enabled: true } },
    origin
  )
  expect(await invoke('listAsks', true, scope)).toEqual([])
  expect(await read()).toMatchObject({ ok: true, result: false })

  const valid = add('test.review', { request: 'Ordinary review' }, origin)
  expect(await invoke('listAsks', true, scope)).toMatchObject([{ id: valid.id }])
  expect(await read()).toMatchObject({ ok: true, result: true })
  expect(invoke('declineAsk', true, { id: valid.id, version: valid.fingerprint, scope })).toEqual({
    ok: true
  })
  expect(await invoke('listAsks', true, scope)).toEqual([])
  expect(await read()).toMatchObject({ ok: true, result: false })
})

it('returns only one bit to the directly paired owner phone and refuses other credentials', async () => {
  queueAsk(
    {
      method: 'test.review',
      kind: 'edit',
      summary: 'Sensitive fixture ask',
      params: { private: 'fixture' },
      chatSessionId: OUTSIDE,
      origin
    },
    store
  )
  const { owner, read, server } = openPhoneReviewFixture()
  const other = server.registry.addDevice('Other phone', 'mobile')
  const desktop = server.registry.addDevice('Desktop', 'runtime')
  const [delegated] = server.registry.upsertDelegatedMobileDevices(desktop, [
    { phoneKey: 'child', name: 'Delegated' }
  ])
  markYourDevice(desktop.deviceId, true)
  markYourDevice(delegated.deviceId, true)

  expect(await read()).toMatchObject({ ok: true, result: true })
  const spoof = {
    caller: { kind: 'paired-device', deviceId: owner.deviceId },
    callerScope: { kind: 'mobile', delegated: false },
    params: { owner: true, hostId: 'local' }
  }
  for (const token of ['unknown credential', other.token, desktop.token, delegated.token]) {
    expect(await server.read(token, spoof)).toMatchObject({ ok: false })
  }
  markYourDevice(owner.deviceId, false)
  expect(await read()).toMatchObject({ ok: false })
  markYourDevice(owner.deviceId, true)
  applyWindowOwnerRule(null)
  expect(await read()).toMatchObject({ ok: false })
  server.registry.removeDevice(owner.deviceId)
  expect(await read()).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
})

it('reads the current owning queue without a desktop subscription and clears after the last review', async () => {
  const { read } = openPhoneReviewFixture()
  const add = (method: string, botId = WILLY_ID, createdAt = Date.now()) =>
    queueAsk(
      {
        method,
        kind: 'edit',
        summary: method,
        params: {},
        chatSessionId: OUTSIDE,
        origin: { ...origin, botId }
      },
      store,
      createdAt
    ).ask
  add('expired', WILLY_ID, Date.now() - ASSISTANT_ASK_STALE_MS - 1)
  add('removed-bot', 'another-host-bot')
  add('assistant.outsideReply')
  expect(await read()).toMatchObject({ ok: true, result: false })
  const first = add('first')
  const last = add('last')
  expect(await read()).toMatchObject({ ok: true, result: true })

  const invoke = assistantAskIpc()
  expect(
    invoke('declineAsk', true, {
      id: first.id,
      version: first.fingerprint,
      scope: { hostId: 'local', sessionId: OUTSIDE }
    })
  ).toEqual({ ok: true })
  expect(await read()).toMatchObject({ ok: true, result: true })
  expect(claimAsk(last.id, 'approve', store)?.status).toBe('running')
  expect(await read()).toMatchObject({ ok: true, result: false })
  finishAsk(last.id, 'interrupted', 'Unknown effect', store, false)
  expect(await read()).toMatchObject({ ok: true, result: false })
  add('about to expire', WILLY_ID, Date.now() - ASSISTANT_ASK_STALE_MS + 60_000)
  expect(await read()).toMatchObject({ ok: true, result: true })
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(Date.now() + 120_000)
    expect(await read()).toMatchObject({ ok: true, result: false })
  } finally {
    vi.useRealTimers()
  }
})
