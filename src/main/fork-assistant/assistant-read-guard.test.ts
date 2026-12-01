// Decision 35 and plan 13: a bot other than the assistant is refused the assistant's memory and chats
// on every read. Every command that could return a chat's or memory's content is classified, so a
// new one fails here until it is.
import { describe, expect, it, vi } from 'vitest'
import { eraseRpcMethods } from '../runtime/rpc/core'
import { ALL_RPC_METHODS } from '../runtime/rpc/methods/rpc-method-registry'
import { setForkCaller, type ForkCaller } from '../fork-bots/fork-caller'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import {
  BOT_DATA_READS,
  NO_BOT_DATA_READS,
  READ_REVIEWED_NAMESPACES,
  assertMayReadAssistant
} from './assistant-read-guard'

// The assistant's chat is "its-chat"; a worker it started was dispatched from that chat.
vi.mock('../fork-bots/fork-session-bot', () => ({
  forkBotOfSession: (sessionId: string) =>
    sessionId === 'its-chat' ? { botId: 'assistant', agent: false, name: 'Assistant' } : null
}))

const HOME = { id: 'assistant', folder: 'assistant', folderWorkspaceId: 'ws-assistant' }

const allNames = eraseRpcMethods(ALL_RPC_METHODS).map((method) => method.name)

function context(caller: ForkCaller | 'window') {
  const value = {
    caller: caller === 'window' ? DESKTOP_RPC_CALLER : LOCAL_CLI_RPC_CALLER,
    runtime: {
      bots: { list: () => [HOME] },
      getOrchestrationDb: () => ({
        getDispatchContextById: () => ({ creator_orca_session_id: 'its-chat' })
      })
    }
  }
  if (caller !== 'window') {
    setForkCaller(value, caller)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard reads only caller, bots and getDispatchContextById.
  return value as unknown as Parameters<typeof assertMayReadAssistant>[1]
}

/** Params that point each kind of read at the assistant. */
function aimedAtAssistant(method: string): unknown {
  const read = BOT_DATA_READS[method]!
  if (!('field' in read)) {
    return {}
  }
  const target =
    read.kind === 'bot'
      ? 'assistant'
      : read.kind === 'chat'
        ? 'its-chat'
        : read.kind === 'dispatch'
          ? 'd1'
          : 'id:ws-assistant'
  return read.field.reduceRight<unknown>((inner, key) => ({ [key]: inner }), target)
}

const otherBot: ForkCaller = { kind: 'bot', botId: 'builder', sessionId: 'b', agent: false }
const itself: ForkCaller = { kind: 'bot', botId: 'assistant', sessionId: 'its-chat', agent: false }
const read = (method: string, who: ForkCaller | 'window') => () =>
  assertMayReadAssistant(
    { method, params: aimedAtAssistant(method) },
    context(who),
    () => 'assistant'
  )

describe('reads of the assistant', () => {
  it('classifies every command that could return a chat or memory, so a new one fails', () => {
    const reviewed = new Set<string>(READ_REVIEWED_NAMESPACES)
    const noData = new Set(
      Object.entries(NO_BOT_DATA_READS).flatMap(([namespace, names]) =>
        names.split(' ').map((name) => `${namespace}.${name}`)
      )
    )
    const unclassified = allNames.filter(
      (name) => reviewed.has(name.split('.')[0]!) && !(name in BOT_DATA_READS) && !noData.has(name)
    )
    expect(unclassified).toEqual([])
    const known = new Set(allNames)
    expect([...Object.keys(BOT_DATA_READS), ...noData].filter((name) => !known.has(name))).toEqual(
      []
    )
  })

  it('refuses another bot or an unproven agent every read aimed at it; lets the owner and itself', () => {
    const located = Object.entries(BOT_DATA_READS).filter(([, kind]) => kind.kind !== 'in-handler')
    for (const [method] of located) {
      expect(read(method, otherBot)).toThrow('fork_memory_not_shared')
      expect(read(method, { kind: 'unknown' })).toThrow('fork_memory_not_shared')
      expect(read(method, 'window')).not.toThrow()
    }
    for (const [method, kind] of located) {
      if (kind.kind !== 'app-only') {
        expect(read(method, itself)).not.toThrow()
      }
    }
  })

  it('leaves reads of another bot alone', () => {
    expect(() =>
      assertMayReadAssistant(
        { method: 'bots.memory.read', params: { botId: 'builder' } },
        context(otherBot),
        () => 'assistant'
      )
    ).not.toThrow()
  })
})
