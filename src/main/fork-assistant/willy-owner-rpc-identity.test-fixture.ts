import { beforeEach, expect, vi } from 'vitest'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { markAssistant } from './assistant-mark'
import { WILLY_BOT_ID } from './willy-owner-identity'
import {
  WILLY,
  FOREMAN,
  foreman,
  willy,
  runtime,
  store,
  call,
  tokens,
  sendMessage
} from './assistant-owner-chat-rpc.test-fixture'

export const assistant = { ...willy, id: WILLY_BOT_ID }
export const recipient = {
  ...foreman,
  folder: 'fixture-foreman',
  id: 'c6dd104d-0453-41b5-bca3-6b187e401e68'
}
beforeEach(() => {
  markAssistant(store, WILLY_BOT_ID)
  const bots = [assistant, recipient]
  vi.mocked(runtime.bots.list).mockReturnValue(bots)
  installForkSessionBots({ bots: () => bots, db: () => runtime.getExistingOrchestrationDb() })
  forkCallerTokens.revokeSession(WILLY)
  tokens.set(WILLY, forkCallerTokens.mint({ botId: WILLY_BOT_ID, sessionId: WILLY, agent: false }))
  forkCallerTokens.revokeSession(FOREMAN)
  tokens.set(
    FOREMAN,
    forkCallerTokens.mint({ botId: recipient.id, sessionId: FOREMAN, agent: false })
  )
})

export async function sendFromWindow(verified: boolean) {
  expect(
    await call(
      'agentSession.send',
      sendMessage(WILLY),
      undefined,
      DESKTOP_RPC_CALLER,
      undefined,
      undefined,
      verified ? 'window' : undefined
    )
  ).toMatchObject({ ok: true, result: { ok: true } })
}

export function botCall(method: string, params: unknown, session = WILLY) {
  return call(method, params, session, undefined, undefined, undefined, 'socket')
}
