import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { STATUS_SWEEP_RPC_METHODS } from '../../shared/fork-bots/fork-status-sweep'
import { readChatArchiveRecord } from '../fork-bots/fork-chat-archive'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { taintChat } from './assistant-always-allow'
import { waitingAsks } from './assistant-ask-store'
import {
  call,
  FOREMAN,
  OUTSIDE,
  tokens,
  WILLY,
  WORKER
} from './assistant-owner-chat-rpc.test-fixture'
import { retireWillyOwnerInput } from './assistant-owner-input'
import { readWillyAudit } from './willy-owner-authority'
import { ownerChat, scenario } from './willy-owner-delivery.test-fixture'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'

const target = { sessionIds: ['missing-synthetic-chat'] }
const paramsFor = (method: string) => (method === 'bots.fork.statusSweepStatus' ? {} : target)

it('requires verified local owner authority on every sweep route before a handler can act', async () => {
  const { rig } = await scenario()
  try {
    const archive = readChatArchiveRecord(FOREMAN)
    const baseline = rig.dispatch.mock.calls.length
    const pendingAsks = waitingAsks()
    const audit = readWillyAudit()
    const worker = forkCallerTokens.mint({ botId: WILLY_BOT_ID, sessionId: WORKER, agent: true })
    tokens.set(WORKER, worker)
    for (const method of STATUS_SWEEP_RPC_METHODS) {
      const params = paramsFor(method)
      for (const session of [WILLY, FOREMAN, OUTSIDE, WORKER]) {
        expect(await localCall(method, params, session)).toMatchObject({ ok: false })
      }
    }
    expect(readWillyAudit()).toEqual(audit)
    expect(waitingAsks()).toEqual(pendingAsks)
    expect(rig.dispatch).toHaveBeenCalledTimes(baseline)
    expect(readChatArchiveRecord(FOREMAN)).toEqual(archive)
    expect(
      await call('bots.fork.statusSweepStatus', {}, undefined, DESKTOP_RPC_CALLER)
    ).toMatchObject({ ok: false, error: { message: /status_sweep_run_not_found/ } })

    await ownerChat(rig)
    expect(await localCall('bots.fork.previewStatusSweep', target)).toMatchObject({
      ok: true,
      result: { mode: 'preview', caller: { kind: 'assistant_owner_chat' } }
    })
    expect(await localCall('bots.fork.runStatusSweep', target)).toMatchObject({
      ok: true,
      result: { mode: 'run', counts: { dispatched: 0 } }
    })
    const started = await localCall('bots.fork.startStatusSweep', target)
    expect(started).toMatchObject({ ok: true, result: { status: 'running' } })
    await eventually(async () =>
      expect(await localCall('bots.fork.statusSweepStatus', {})).toMatchObject({
        ok: true,
        result: { status: 'completed' }
      })
    )
    expect(waitingAsks()).toEqual(pendingAsks)
    await eventually(() =>
      expect(readWillyAudit()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            actor: WILLY_BOT_ID,
            grantId: null,
            command: 'bots.fork.startStatusSweep',
            result: 'succeeded'
          })
        ])
      )
    )

    const ownerToken = tokens.get(WILLY)
    expect(
      await localCall('bots.fork.runStatusSweep', target, FOREMAN, randomUUID(), ownerToken)
    ).toMatchObject({ ok: false })
    taintChat(WILLY)
    expect(await localCall('bots.fork.startStatusSweep', target)).toMatchObject({ ok: false })
    retireWillyOwnerInput(rig.store, WILLY)
    const beforeRevoked = readWillyAudit()
    for (const method of STATUS_SWEEP_RPC_METHODS) {
      expect(await localCall(method, paramsFor(method))).toMatchObject({ ok: false })
    }
    expect(readWillyAudit()).toEqual(beforeRevoked)
    expect(waitingAsks()).toEqual(pendingAsks)
    expect(rig.dispatch).toHaveBeenCalledTimes(baseline + 1)
    expect(readChatArchiveRecord(FOREMAN)).toEqual(archive)
    expect(
      await call('bots.fork.runStatusSweep', target, undefined, DESKTOP_RPC_CALLER)
    ).toMatchObject({ ok: true, result: { mode: 'run', caller: { kind: 'owner' } } })
  } finally {
    await rig.dispose()
  }
})
