import { describe, expect, it } from 'vitest'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER,
  type RpcCallerIdentity
} from '../../rpc/callers/rpc-caller-identity'
import { NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE } from '../../../../shared/native-chat/transcript/continuation/native-chat-usage-limit-cut'
import { WORKER_CHAT_REFUSAL, assertNotTypingIntoWorker } from './worker-chat-read-only'

const isWorker = (id: string) => id === 'worker'

function call(method: string, params: unknown, caller: RpcCallerIdentity) {
  return () => assertNotTypingIntoWorker({ method, params }, { caller }, isWorker)
}

describe('a worker chat', () => {
  it('takes no words from a person, on any window, phone or computer', () => {
    const people: RpcCallerIdentity[] = [
      DESKTOP_RPC_CALLER,
      { kind: 'paired-device', deviceId: 'phone' }
    ]
    for (const caller of people) {
      expect(call('agentSession.send', { envelope: { sessionId: 'worker' } }, caller)).toThrow(
        WORKER_CHAT_REFUSAL
      )
      expect(call('agentSession.queuedMessageSend', { sessionId: 'worker' }, caller)).toThrow(
        WORKER_CHAT_REFUSAL
      )
      expect(call('agentSession.threadGoal', { sessionId: 'worker' }, caller)).toThrow(
        WORKER_CHAT_REFUSAL
      )
    }
  })

  it('still takes its instructions from the agent running it', () => {
    expect(
      call('agentSession.send', { envelope: { sessionId: 'worker' } }, LOCAL_CLI_RPC_CALLER)
    ).not.toThrow()
    expect(
      call(
        'agentSession.send',
        { envelope: { sessionId: 'worker' } },
        { kind: 'paired-device', deviceId: 'phone', agent: true }
      )
    ).not.toThrow()
  })

  it('lets a person continue a worker a usage limit stopped, with the fixed words only', () => {
    const continueWith = (text: string) => ({
      envelope: { sessionId: 'worker' },
      usageLimitContinuationOfTurnItemId: 'turn-1',
      body: { blocks: [{ type: 'text', text }] }
    })
    expect(
      call(
        'agentSession.send',
        continueWith(NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE),
        DESKTOP_RPC_CALLER
      )
    ).not.toThrow()
    expect(
      call('agentSession.send', continueWith('Do something else instead.'), DESKTOP_RPC_CALLER)
    ).toThrow(WORKER_CHAT_REFUSAL)
  })

  it('lets a person answer what the worker asks, and type into any other chat', () => {
    expect(
      call('agentSession.respondToQuestion', { sessionId: 'worker' }, DESKTOP_RPC_CALLER)
    ).not.toThrow()
    // Asking whether a send was recorded only reads.
    expect(
      call('agentSession.sendRecorded', { sessionId: 'worker' }, DESKTOP_RPC_CALLER)
    ).not.toThrow()
    expect(
      call('agentSession.send', { envelope: { sessionId: 'chat' } }, DESKTOP_RPC_CALLER)
    ).not.toThrow()
  })
})
