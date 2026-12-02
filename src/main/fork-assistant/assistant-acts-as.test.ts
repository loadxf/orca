// Plan 13: a call made with the assistant's token that names another bot to act as is refused.
import { describe, expect, it } from 'vitest'
import { setForkCaller, type ForkCaller } from '../fork-bots/fork-caller'
import { LOCAL_CLI_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { ACTS_AS_ANOTHER, assertAssistantActsAsItself } from './assistant-acts-as'

const BOTS: Record<string, string> = { 'its-chat': 'assistant', 'its-token': 'assistant' }
const botOf = (value: string) => BOTS[value] ?? 'builder'
const fields = [
  { key: 'botToken', botOf },
  { key: 'callerSessionId', botOf },
  { key: 'sessionId', botOf, methods: new Set(['connector.act']) }
]

function acts(caller: ForkCaller, method: string, params: Record<string, string>) {
  const context = { caller: LOCAL_CLI_RPC_CALLER }
  setForkCaller(context, caller)
  return () => assertAssistantActsAsItself({ method, params }, context, 'assistant', fields)
}

const assistant: ForkCaller = {
  kind: 'bot',
  botId: 'assistant',
  sessionId: 'its-chat',
  agent: false
}
const builder: ForkCaller = { kind: 'bot', botId: 'builder', sessionId: 'b', agent: false }

describe('the assistant acts as itself', () => {
  it('refuses its call when the params name another bot’s token or chat', () => {
    expect(acts(assistant, 'google.gmail.send', { botToken: 'builder-token' })).toThrow(
      ACTS_AS_ANOTHER
    )
    expect(acts(assistant, 'bots.items.add', { callerSessionId: 'builder-chat' })).toThrow(
      ACTS_AS_ANOTHER
    )
    expect(acts(assistant, 'connector.act', { sessionId: 'builder-chat' })).toThrow(ACTS_AS_ANOTHER)
  })

  it('lets its own names through, and leaves other bots and other fields alone', () => {
    expect(acts(assistant, 'google.gmail.send', { botToken: 'its-token' })).not.toThrow()
    expect(acts(assistant, 'connector.act', { sessionId: 'its-chat' })).not.toThrow()
    expect(acts(assistant, 'agent.read', { sessionId: 'builder-chat' })).not.toThrow()
    expect(acts(builder, 'connector.act', { sessionId: 'its-chat' })).not.toThrow()
  })
})
