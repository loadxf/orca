// Plan 13: the assistant cannot be deleted, a second one cannot be created, and an agent's command to
// change its settings is refused.
import { beforeEach, describe, expect, it } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { ForkStore } from '../fork-store/fork-store'
import { setForkCaller, type ForkCaller } from '../fork-bots/fork-caller'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { ensureAssistant, type AssistantHost } from './assistant-create'
import { assistantBotId } from './assistant-mark'
import {
  ASSISTANT_NOT_DELETABLE,
  ASSISTANT_OWNER_ONLY,
  assertAssistantSettingsCaller
} from './assistant-settings-guard'

/** The guard as the call checkpoint runs it, reading this test's store. */
const guard = (...[method, params, context]: Parameters<typeof assertAssistantSettingsCaller>) =>
  assertAssistantSettingsCaller(method, params, context, () => assistantBotId(store))

let store = ForkStore.inMemory()

function botsHost(): AssistantHost & { made: Bot[] } {
  const made: Bot[] = []
  return {
    made,
    bots: {
      enabled: () => true,
      list: () => made,
      create: async ({ name }) => {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard and create read only id and name.
        const bot = { id: `bot-${made.length + 1}`, name } as Bot
        made.push(bot)
        return bot
      },
      update: async (id) => {
        const bot = made.find((entry) => entry.id === id)
        if (!bot) {
          throw new Error('bot_not_found')
        }
        return bot
      },
      endFirstRun: async () => {},
      generationRevision: async () => ({ revision: 0 }),
      setAvatarImage: async (id) => made.find((entry) => entry.id === id) ?? made[0]
    },
    newBotAgent: async () => 'codex',
    readDefaultPicture: async () => new Uint8Array()
  }
}

function callFrom(caller: ForkCaller | 'window') {
  const context = {
    caller: caller === 'window' ? DESKTOP_RPC_CALLER : LOCAL_CLI_RPC_CALLER,
    runtime: {
      bots: { enabled: () => true, list: () => [] },
      showAutomation: (id: string) => ({ bot: { botId: id === 'its-own' ? assistant() : 'other' } })
    }
  }
  if (caller !== 'window') {
    setForkCaller(context, caller)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard reads only caller, bots and showAutomation.
  return context as unknown as Parameters<typeof assertAssistantSettingsCaller>[2]
}

const assistant = (): string => assistantBotId(store) ?? ''
const fromAssistant: ForkCaller = { kind: 'bot', botId: 'bot-1', sessionId: 's', agent: false }
const fromOtherBot: ForkCaller = { kind: 'bot', botId: 'bot-9', sessionId: 't', agent: false }
const fromUnknownAgent: ForkCaller = { kind: 'unknown' }

describe('the assistant', () => {
  beforeEach(async () => {
    store = ForkStore.inMemory()
    await ensureAssistant(botsHost(), store)
  })

  it('is made once: a second call, at once or later, makes no second one', async () => {
    const host = botsHost()
    store = ForkStore.inMemory()
    await Promise.all([ensureAssistant(host, store), ensureAssistant(host, store)])
    await ensureAssistant(host, store)
    expect(host.made.map((bot) => bot.name)).toEqual(['Willy'])
    expect(assistantBotId(store)).toBe('bot-1')
  })

  it('cannot be deleted, even from the window', () => {
    for (const caller of ['window', fromAssistant, fromUnknownAgent] as const) {
      expect(() => guard('bots.delete', { botId: assistant() }, callFrom(caller))).toThrow(
        ASSISTANT_NOT_DELETABLE
      )
    }
  })

  it('has its settings and reach changed only from the window', () => {
    const changes: [string, unknown][] = [
      ['bots.update', { botId: assistant(), name: 'Renamed' }],
      ['bots.tools.add', { botId: assistant(), name: 'mail' }],
      ['google.bot.set', { botId: assistant(), google: true }],
      ['bots.fork.setBotMemorySharing', { botId: assistant() }]
    ]
    // Its own reach is an ask (plan 5.1, A27): the guard lets it through to the hold step.
    const reach = new Set(['bots.tools.add', 'google.bot.set'])
    for (const [method, params] of changes) {
      expect(() => guard(method, params, callFrom('window'))).not.toThrow()
      for (const caller of [fromAssistant, fromOtherBot, fromUnknownAgent]) {
        const call = () => guard(method, params, callFrom(caller))
        if (caller === fromAssistant && reach.has(method)) {
          expect(call).not.toThrow()
        } else {
          expect(call).toThrow(ASSISTANT_OWNER_ONLY)
        }
      }
    }
  })

  it('makes and changes its own schedules; another bot cannot make one that runs it', () => {
    const runIt = { bot: { botId: assistant() } }
    expect(() => guard('automation.create', runIt, callFrom(fromAssistant))).not.toThrow()
    expect(() =>
      guard('automation.delete', { id: 'its-own' }, callFrom(fromAssistant))
    ).not.toThrow()
    expect(() => guard('automation.create', runIt, callFrom(fromOtherBot))).toThrow(
      ASSISTANT_OWNER_ONLY
    )
    expect(() => guard('automation.update', { id: 'its-own' }, callFrom(fromOtherBot))).toThrow(
      ASSISTANT_OWNER_ONLY
    )
  })

  it('leaves other bots as they are', () => {
    expect(() => guard('bots.delete', { botId: 'bot-9' }, callFrom(fromUnknownAgent))).not.toThrow()
  })
})
