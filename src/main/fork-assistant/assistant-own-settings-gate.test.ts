// The assistant's own settings decide what it may do unasked, so no agent may change them: not an
// agent's `orca` call, not a bot's chat with its caller token, not the assistant itself. Dispatched
// through the real dispatcher, so the guard's place before the ask-first hold is covered too.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { OrcaRuntimeService } from '../runtime/orca-runtime'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import type { RpcRequest } from '../runtime/rpc/core'
import type { RpcCallerIdentity } from '../runtime/rpc/callers/rpc-caller-identity'
import { FORK_ASSISTANT_SETTINGS_METHODS } from '../runtime/rpc/methods/fork-assistant-settings-methods'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import { markAssistant } from './assistant-mark'
import { readAlwaysAllow, writeAlwaysAllow } from './assistant-always-allow'
import { ASSISTANT_OWN_SETTINGS_METHODS } from './assistant-own-settings-gate'

const store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

const ALLOW_DELETE = { kind: 'delete', on: true }
// Valid params for each, so a refusal can only be the caller's.
const VALID_PARAMS: Readonly<Record<string, unknown>> = {
  'bots.fork.setAssistantAlwaysAllow': ALLOW_DELETE,
  'bots.fork.setAssistantToolFreeAgent': { agent: 'codex' },
  'bots.fork.setAssistantLimits': {
    limits: {
      level: 'messages',
      quietFrom: 1,
      quietUntil: 2,
      messagesPerDay: 999,
      routineRunsPerDay: 999,
      reviewRunsPerDay: 999
    }
  },
  'bots.fork.setAssistantRoutines': { routines: { brief: { on: true, hour: 3 } } },
  'bots.fork.setAssistantFollowUps': { on: true }
}

function dispatch(
  context: Parameters<RpcDispatcher['dispatch']>[1],
  request: Partial<RpcRequest> = {}
) {
  return new RpcDispatcher({
    runtime: new OrcaRuntimeService(null),
    methods: FORK_ASSISTANT_SETTINGS_METHODS
  }).dispatch(
    {
      id: 'call',
      authToken: 'local',
      method: 'bots.fork.setAssistantAlwaysAllow',
      params: ALLOW_DELETE,
      ...request
    },
    context
  )
}

afterEach(() => {
  applyWindowOwnerRule(null)
  store.delete('assistant.alwaysAllow', 'settings')
})

describe('the assistant’s own settings', () => {
  it('refuses every agent caller and stores nothing, the assistant’s own chat included', async () => {
    markAssistant(store, 'willy')
    const willy = forkCallerTokens.mint({ botId: 'willy', sessionId: 'willy-chat', agent: false })
    const agentCalls: [Parameters<RpcDispatcher['dispatch']>[1], Partial<RpcRequest>][] = [
      [{ caller: { kind: 'local-cli' } }, {}],
      [{ caller: { kind: 'local-cli' } }, { forkCallerToken: willy }],
      [{ caller: { kind: 'paired-device', deviceId: 'phone', agent: true } }, {}]
    ]
    for (const ruleOn of [false, true]) {
      applyWindowOwnerRule(ruleOn ? (deviceId) => deviceId === 'phone' : null)
      for (const [context, request] of agentCalls) {
        for (const method of ASSISTANT_OWN_SETTINGS_METHODS) {
          const response = await dispatch(context, {
            ...request,
            method,
            params: VALID_PARAMS[method]
          })
          expect(response.ok, `${method} answered an agent`).toBe(false)
        }
      }
    }
    expect(readAlwaysAllow(store)).toEqual({})
    expect(store.read('assistant.toolFreeAgent', 'agent')).toBeUndefined()
    expect(store.read('assistant.limits', 'settings')).toBeUndefined()
    expect(store.read('assistant.routines', 'settings')).toBeUndefined()
  })

  it('refuses every other person-shaped caller: an unmarked or delegated phone, a paired computer, a scripted client', async () => {
    applyWindowOwnerRule((deviceId) => deviceId === 'marked')
    const marked: RpcCallerIdentity = { kind: 'paired-device', deviceId: 'marked' }
    const refused = [
      // A phone not marked as the owner's, and the marked one reached through a paired computer.
      { caller: { kind: 'paired-device', deviceId: 'other' }, callerScope: { kind: 'mobile' } },
      { caller: marked, callerScope: { kind: 'mobile', delegated: true } },
      // A marked paired computer, whose script need not say it is an agent.
      { caller: marked, callerScope: { kind: 'runtime-paired', grants: [] } },
      // A client that left out the CLI capability and claims no phone scope at all.
      { caller: marked },
      { caller: marked, clientKind: 'runtime' },
      // `desktop` with a paired scope is never the window's own call.
      { caller: { kind: 'desktop' }, callerScope: { kind: 'mobile' } }
    ] satisfies Parameters<RpcDispatcher['dispatch']>[1][]
    for (const context of refused) {
      expect((await dispatch(context)).ok, JSON.stringify(context)).toBe(false)
    }
    expect(readAlwaysAllow(store)).toEqual({})
  })

  it('refuses even a phone on a host without a window, which has no marks to trust', async () => {
    applyWindowOwnerRule(null)
    const phone = await dispatch({
      caller: { kind: 'paired-device', deviceId: 'marked' },
      callerScope: { kind: 'mobile' }
    })
    expect(phone.ok).toBe(false)
    expect(readAlwaysAllow(store)).toEqual({})
  })

  it('takes the change from the window and from the owner’s marked phone', async () => {
    applyWindowOwnerRule((deviceId) => deviceId === 'marked')
    expect((await dispatch({ caller: { kind: 'desktop' } })).ok).toBe(true)
    expect(readAlwaysAllow(store)).toEqual({ delete: { on: true, only: [] } })
    store.delete('assistant.alwaysAllow', 'settings')
    const phone = await dispatch({
      caller: { kind: 'paired-device', deviceId: 'marked' },
      callerScope: { kind: 'mobile' }
    })
    expect(phone.ok).toBe(true)
    expect(readAlwaysAllow(store)).toEqual({ delete: { on: true, only: [] } })
  })

  it('keeps a kind’s saved list, however long the window made it, when a switch leaves it out', async () => {
    const people = Array.from({ length: 150 }, (_, index) => `p${index}@example.com`)
    writeAlwaysAllow({ 'send-outside': { on: true, only: people } }, store)
    const response = await dispatch(
      { caller: { kind: 'desktop' } },
      { params: { kind: 'delete', on: true } }
    )
    expect(response.ok).toBe(true)
    expect(readAlwaysAllow(store)['send-outside']?.only).toEqual(people)
  })

  it('refuses a field the window never sends', async () => {
    const response = await dispatch(
      { caller: { kind: 'desktop' } },
      { params: { ...ALLOW_DELETE, extra: 1 } }
    )
    expect(response.ok).toBe(false)
    expect(readAlwaysAllow(store)).toEqual({})
  })
})
