// Plan 13 and 17 (A30): an ask-first call with no token that Orca can still tie to the assistant's
// chat becomes an ask; one that names no chat of the assistant runs as before.
import { describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import { setForkCaller } from '../fork-bots/fork-caller'
import { LOCAL_CLI_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { holdForOwner } from './assistant-ask-hold'
import { queueAsk } from './assistant-ask-store'

vi.mock('../fork-bots/fork-session-bot', () => ({
  forkBotOfSession: (sessionId: string) =>
    sessionId === 'its-chat' ? { botId: 'assistant', agent: false, name: 'Assistant' } : null
}))

async function call(params: Record<string, unknown>) {
  const store = ForkStore.inMemory()
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the hold reads only bots.list; nothing runs.
  const runtime = { bots: { list: () => [] } } as never
  const context = { caller: LOCAL_CLI_RPC_CALLER, runtime }
  setForkCaller(context, { kind: 'unknown' })
  return holdForOwner(
    { method: 'github.mergePR', params },
    context,
    () => {},
    'assistant',
    (input) => queueAsk(input, store),
    () => true
  )
}

describe('a call with no token', () => {
  it('asks when it names the assistant’s chat, and runs as before when it names none', async () => {
    expect(await call({ number: 1, callerSessionId: 'its-chat' })).not.toBeNull()
    expect(await call({ number: 1 })).toBeNull()
    expect(await call({ number: 1, callerSessionId: 'someone-else' })).toBeNull()
  })

  it('is held even under always allow, since naming the chat is only a claim', async () => {
    expect(await call({ number: 1, callerSessionId: 'its-chat' })).toHaveProperty('heldForOwner')
  })
})
