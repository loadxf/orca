import { describe, expect, it } from 'vitest'
import {
  FORK_CALLER_TOKEN_PARAM,
  FORK_GATED_RPC_METHODS
} from '../../shared/fork-bots/fork-gated-methods'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import {
  FORK_CALLER_TOKEN_REQUIRED,
  forkCallerOf,
  resolveForkCaller,
  setForkCaller
} from './fork-caller'
import { forkCallerTokens } from './fork-caller-tokens'
import { ForkStore } from '../fork-store/fork-store'
import { forkSessionGrantAtLaunch, recordForkSessionGrant } from './fork-session-grants'

const GATED = [...FORK_GATED_RPC_METHODS]

describe('fork caller tokens on gated commands', () => {
  it('refuses an agent with no token or an unknown one on every gated command', () => {
    for (const method of GATED) {
      expect(() => resolveForkCaller(method, { botId: 'b' }, LOCAL_CLI_RPC_CALLER)).toThrow(
        FORK_CALLER_TOKEN_REQUIRED
      )
      expect(() =>
        resolveForkCaller(method, { [FORK_CALLER_TOKEN_PARAM]: 'forged' }, LOCAL_CLI_RPC_CALLER)
      ).toThrow(FORK_CALLER_TOKEN_REQUIRED)
    }
  })

  it('names the bot and chat a minted token was given to', () => {
    const token = forkCallerTokens.mint({ botId: 'bot-a', sessionId: 'chat-1', agent: false })
    for (const method of GATED) {
      expect(
        resolveForkCaller(method, { [FORK_CALLER_TOKEN_PARAM]: token }, LOCAL_CLI_RPC_CALLER)
      ).toEqual({ kind: 'bot', botId: 'bot-a', sessionId: 'chat-1', agent: false })
    }
  })

  it('never asks the person in the app for a token', () => {
    for (const method of GATED) {
      expect(resolveForkCaller(method, {}, DESKTOP_RPC_CALLER)).toEqual({ kind: 'owner' })
    }
  })

  it('refuses a deleted bot token and lets a dispatched worker carry its bot as an agent', () => {
    const chat = forkCallerTokens.mint({ botId: 'bot-b', sessionId: 'chat-2', agent: false })
    const starter = resolveForkCaller(
      'orchestration.workerStart',
      { [FORK_CALLER_TOKEN_PARAM]: chat },
      LOCAL_CLI_RPC_CALLER
    )
    forkCallerTokens.noteDispatch('dispatch-1', 'chat-2', starter)
    forkCallerTokens.mintForDispatchWorker('dispatch-1', 'worker-1')
    const worker = forkCallerTokens.envFor('worker-1').ORCA_FORK_CALLER_TOKEN
    expect(
      resolveForkCaller('bots.chats', { [FORK_CALLER_TOKEN_PARAM]: worker }, LOCAL_CLI_RPC_CALLER)
    ).toEqual({ kind: 'bot', botId: 'bot-b', sessionId: 'worker-1', agent: true })

    forkCallerTokens.revokeBot('bot-b')
    expect(() =>
      resolveForkCaller('bots.chats', { [FORK_CALLER_TOKEN_PARAM]: worker }, LOCAL_CLI_RPC_CALLER)
    ).toThrow(FORK_CALLER_TOKEN_REQUIRED)
  })

  it('gives a worker no bot when its start named the bot chat without that chat’s token', () => {
    const chat = forkCallerTokens.mint({ botId: 'bot-d', sessionId: 'chat-4', agent: false })
    const other = forkCallerTokens.mint({ botId: 'bot-e', sessionId: 'chat-5', agent: false })
    const start = (token: string | undefined) =>
      resolveForkCaller(
        'orchestration.workerStart',
        token ? { [FORK_CALLER_TOKEN_PARAM]: token } : {},
        LOCAL_CLI_RPC_CALLER
      )
    // The Dispatch names chat-4 as its creator, as a caller claiming that session id gets.
    forkCallerTokens.noteDispatch('dispatch-2', 'chat-4', start(undefined))
    forkCallerTokens.mintForDispatchWorker('dispatch-2', 'worker-2')
    forkCallerTokens.noteDispatch('dispatch-3', 'chat-4', start(other))
    forkCallerTokens.mintForDispatchWorker('dispatch-3', 'worker-3')
    forkCallerTokens.noteDispatch('dispatch-4', 'chat-4', start(chat))
    forkCallerTokens.mintForDispatchWorker('dispatch-4', 'worker-4')
    expect(forkCallerTokens.envFor('worker-2')).toEqual({})
    expect(forkCallerTokens.envFor('worker-3')).toEqual({})
    expect(forkCallerTokens.envFor('worker-4').ORCA_FORK_CALLER_TOKEN).toBeTruthy()
  })

  it('gives a token only to a chat recorded as the bot’s, not to any chat in its home', () => {
    const store = ForkStore.inMemory()
    recordForkSessionGrant(store, { botId: 'bot-f', sessionId: 'bot-chat', agent: false })
    const clearedFrom = new Map([['after-clear', 'bot-chat']])
    const chatOf = (id: string) => clearedFrom.get(id) ?? id
    expect(forkSessionGrantAtLaunch(store, 'bot-chat', chatOf)).toEqual({
      botId: 'bot-f',
      sessionId: 'bot-chat',
      agent: false
    })
    // `/clear` starts a new record of the same chat.
    expect(forkSessionGrantAtLaunch(store, 'after-clear', chatOf)).toEqual({
      botId: 'bot-f',
      sessionId: 'after-clear',
      agent: false
    })
    // An agent-launched chat in the bot's home folder was never recorded.
    expect(forkSessionGrantAtLaunch(store, 'launched-in-home', chatOf)).toBeNull()
  })

  it('refuses a stopped chat’s token; its relaunch gets a new one', () => {
    const grant = { botId: 'bot-g', sessionId: 'chat-7', agent: false }
    const before = forkCallerTokens.mint(grant)
    forkCallerTokens.revokeSession('chat-7')
    expect(() =>
      resolveForkCaller('bots.chats', { [FORK_CALLER_TOKEN_PARAM]: before }, LOCAL_CLI_RPC_CALLER)
    ).toThrow(FORK_CALLER_TOKEN_REQUIRED)
    expect(forkCallerTokens.envFor('chat-7')).toEqual({})
    const after = forkCallerTokens.mint(grant)
    expect(after).not.toBe(before)
    expect(
      resolveForkCaller('bots.chats', { [FORK_CALLER_TOKEN_PARAM]: after }, LOCAL_CLI_RPC_CALLER)
    ).toEqual({ kind: 'bot', ...grant })
  })

  it('keeps who called on the copy of the call context a handler gets', () => {
    const token = forkCallerTokens.mint({ botId: 'bot-c', sessionId: 'chat-3', agent: false })
    const context = { caller: LOCAL_CLI_RPC_CALLER }
    setForkCaller(
      context,
      resolveForkCaller(
        'bots.fork.setProjectBots',
        { [FORK_CALLER_TOKEN_PARAM]: token },
        LOCAL_CLI_RPC_CALLER
      )
    )
    // The dispatcher calls handlers with `{ ...context, ... }`.
    const handed = { ...context, requestId: 'r1' }
    expect(forkCallerOf(handed)).toEqual({
      kind: 'bot',
      botId: 'bot-c',
      sessionId: 'chat-3',
      agent: false
    })
    // An agent's call nobody judged proves nothing; only the person's is the owner's.
    expect(forkCallerOf({ caller: LOCAL_CLI_RPC_CALLER })).toEqual({ kind: 'unknown' })
    expect(forkCallerOf({ caller: DESKTOP_RPC_CALLER })).toEqual({ kind: 'owner' })
  })

  it('refuses retired assistant credentials on ordinary local CLI methods and preserves other callers', () => {
    const sessionId = 'assistant-provider-chat'
    const grant = { sessionId, botId: 'assistant', agent: false }
    const legacy = forkCallerTokens.mint(grant)
    const ordinary = forkCallerTokens.mint({
      sessionId: 'ordinary-provider-chat',
      botId: 'other',
      agent: false
    })
    forkCallerTokens.bindProviderLaunch(sessionId, 1, 'first-reservation')
    const first = forkCallerTokens.envFor(sessionId).ORCA_FORK_CALLER_TOKEN
    forkCallerTokens.bindProviderLaunch(sessionId, 2, 'next-reservation')
    const next = forkCallerTokens.envFor(sessionId).ORCA_FORK_CALLER_TOKEN
    try {
      for (const stale of [legacy, first]) {
        expect(() => resolveForkCaller('repo.add', {}, LOCAL_CLI_RPC_CALLER, stale)).toThrow(
          FORK_CALLER_TOKEN_REQUIRED
        )
      }
      expect(resolveForkCaller('repo.add', {}, LOCAL_CLI_RPC_CALLER, next)).toEqual({
        kind: 'bot',
        ...grant,
        launchFence: 2
      })
      expect(resolveForkCaller('status.get', {}, LOCAL_CLI_RPC_CALLER, ordinary)).toMatchObject({
        kind: 'bot',
        botId: 'other'
      })
      expect(
        resolveForkCaller('status.get', {}, LOCAL_CLI_RPC_CALLER, 'another-runtime-token')
      ).toEqual({ kind: 'unknown' })
      expect(
        resolveForkCaller(
          'status.get',
          {},
          { kind: 'paired-device', deviceId: 'peer', agent: true },
          first
        )
      ).toEqual({ kind: 'unknown' })
    } finally {
      forkCallerTokens.revokeSession(sessionId)
      forkCallerTokens.revokeSession('ordinary-provider-chat')
    }
  })
})
