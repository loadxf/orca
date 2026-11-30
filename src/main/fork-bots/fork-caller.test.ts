import { describe, expect, it } from 'vitest'
import {
  FORK_CALLER_TOKEN_PARAM,
  FORK_GATED_RPC_METHODS
} from '../../shared/fork-bots/fork-gated-methods'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { FORK_CALLER_TOKEN_REQUIRED, resolveForkCaller } from './fork-caller'
import { forkCallerTokens } from './fork-caller-tokens'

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
    forkCallerTokens.mint({ botId: 'bot-b', sessionId: 'chat-2', agent: false })
    forkCallerTokens.noteDispatch('dispatch-1', 'chat-2')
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
})
