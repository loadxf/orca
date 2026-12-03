// Plan 13: another bot's request and a message from a device not marked as yours never reach a chat
// of the assistant's with tools.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import {
  YOURS_CHAT_REFUSAL,
  assertMayTypeIntoAssistantChat,
  assistantRequestNeedsOutsideChat
} from './assistant-chat-inbox'

const withTools = (id: string) => id === 'home' || id === 'yours'
const phone = (deviceId: string): RpcCallerIdentity => ({ kind: 'paired-device', deviceId })

function types(sessionId: string, caller: RpcCallerIdentity, method = 'agentSession.send') {
  return () =>
    assertMayTypeIntoAssistantChat(
      { method, params: { envelope: { sessionId } } },
      { caller },
      withTools
    )
}

describe('a chat of the assistant’s with tools', () => {
  beforeEach(() => applyWindowOwnerRule((deviceId) => deviceId === 'my-phone'))
  afterEach(() => applyWindowOwnerRule(null))

  it('takes words only from the window or a device marked as yours', () => {
    expect(types('home', DESKTOP_RPC_CALLER)).not.toThrow()
    expect(types('yours', phone('my-phone'))).not.toThrow()
    for (const method of [
      'agentSession.send',
      'agentSession.queuedMessageUpdate',
      'agentSession.respondToApproval',
      'agentSession.threadGoal'
    ]) {
      expect(types('home', phone('desk'), method)).toThrow(YOURS_CHAT_REFUSAL)
      expect(types('yours', LOCAL_CLI_RPC_CALLER, method)).toThrow(YOURS_CHAT_REFUSAL)
    }
    expect(types('outside', phone('desk'))).not.toThrow()
  })

  it('lets only you change what it does next: its queue, its turn, a restart’s continue', () => {
    for (const method of ['agentSession.cancel', 'agentSession.queuedMessageDelete']) {
      expect(types('home', LOCAL_CLI_RPC_CALLER, method)).toThrow(YOURS_CHAT_REFUSAL)
      expect(types('outside', LOCAL_CLI_RPC_CALLER, method)).not.toThrow()
    }
    const restart = (params: unknown, caller: RpcCallerIdentity) => () =>
      assertMayTypeIntoAssistantChat(
        { method: 'agentSession.restartContinue', params },
        { caller },
        withTools
      )
    expect(restart({}, phone('desk'))).toThrow(YOURS_CHAT_REFUSAL)
    expect(restart({ sessionIds: ['outside', 'home'] }, phone('desk'))).toThrow(YOURS_CHAT_REFUSAL)
    expect(restart({ sessionIds: ['outside'] }, phone('desk'))).not.toThrow()
    expect(restart({}, DESKTOP_RPC_CALLER)).not.toThrow()
  })

  it('sends another bot’s request to an outside chat unless it names one', () => {
    const bot = { id: 'assistant' }
    expect(
      assistantRequestNeedsOutsideChat({ bot, via: 'alias', chat: null }, 'assistant', withTools)
    ).toBe(true)
    expect(
      assistantRequestNeedsOutsideChat(
        { bot, via: 'address', chat: 'yours' },
        'assistant',
        withTools
      )
    ).toBe(true)
    expect(
      assistantRequestNeedsOutsideChat(
        { bot, via: 'address', chat: 'outside' },
        'assistant',
        withTools
      )
    ).toBe(false)
    expect(
      assistantRequestNeedsOutsideChat(
        { bot: { id: 'builder' }, via: 'alias', chat: null },
        'assistant',
        withTools
      )
    ).toBe(false)
  })
})
