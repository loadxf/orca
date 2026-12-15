import { describe, expect, it } from 'vitest'
import type { DaemonClient } from '../daemon/transport/client/daemon-client'
import type { ProviderRelayInfo } from '../daemon/protocol/daemon-provider-relay-protocol'
import {
  keptProviderRelayOutstanding,
  listKeptProviderRelays,
  registerReattachableProviderRelayAgent,
  beginProviderRelayRunAsk,
  forgetProviderRelayRunVerdict,
  keptProviderRelay,
  rememberKeptProviderRelay,
  noteProviderRelayRunVerdict,
  providerRelayRunUnknown
} from './provider-relay-launch-inventory'
import {
  dropListedProviderRelay,
  retireKeptProviderForFreshContext
} from './provider-relay-chat-drop'
import { providerRelayChannel } from './provider-relay-channel'

const ended = (chatKey: string, agent: string, unread: boolean): ProviderRelayInfo => ({
  relayId: `r-${chatKey}`,
  chatKey,
  agent,
  pid: 7,
  spawnedAtMs: 1,
  attached: false,
  exit: { code: 0, signal: null },
  nextSeq: unread ? 9 : 5,
  ackedSeq: 4,
  pendingCount: 0
})

it('replaces only the recorded detached relay after its daemon proves exit', async () => {
  const instance = 'fixture-fresh-context'
  const live = { ...ended('legacy-outside', 'claude-fixture', false), exit: null }
  let listing = [live, { ...ended('other-chat', 'claude-fixture', false), exit: null }]
  const closed: unknown[] = []
  const client = {
    getDaemonIdentity: () => ({ providerRelay: true, launchNonce: instance, pid: 1 }),
    onEvent: () => () => {},
    onDisconnected: () => () => {},
    request: async (type: string, payload: unknown) => {
      if (type === 'relayClose') {
        closed.push(payload)
        listing = listing.filter(({ relayId }) => relayId !== live.relayId)
      }
      return type === 'relayList' ? { daemonInstance: instance, relays: listing } : {}
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: this fixture supplies the channel's daemon transport members.
  const channel = providerRelayChannel(client as unknown as DaemonClient)
  const record = {
    sessionId: live.chatKey,
    provider: 'claude',
    location: { executionHostId: 'local' },
    lastRunPlacement: {
      fence: 1,
      kind: 'relayed',
      relayId: live.relayId,
      daemon: { instance, pid: 1, startedAtMs: 1 },
      agent: { hostId: 'local', pid: 7, processStartTimeMs: null, spawnToken: 'old-writer' }
    }
  }
  rememberKeptProviderRelay(live.chatKey, { channel, info: live })
  listing[0] = { ...live, nextSeq: live.nextSeq + 1 }
  await expect(retireKeptProviderForFreshContext(record)).resolves.toBe('unread')
  expect(closed).toEqual([])
  expect(keptProviderRelay(live.chatKey)?.info.relayId).toBe(live.relayId)
  listing[0] = live
  await expect(retireKeptProviderForFreshContext(record)).resolves.toBe('retired')
  expect(closed).toEqual([{ relayId: live.relayId }])
  expect(keptProviderRelay(live.chatKey)).toBeUndefined()
  expect(listing.map(({ chatKey }) => chatKey)).toEqual(['other-chat'])
})

describe('kept relays whose agent ended while no app was attached', () => {
  it('are opened once only by an integration that opens ended agents, and only an integration this build cannot reattach is ended at launch', async () => {
    registerReattachableProviderRelayAgent('opens-ended', { opensEnded: true })
    registerReattachableProviderRelayAgent('live-only')
    expect(keptProviderRelayOutstanding(ended('a', 'opens-ended', true))).toBe(true)
    expect(keptProviderRelayOutstanding(ended('b', 'opens-ended', false))).toBe(false)
    expect(keptProviderRelayOutstanding(ended('c', 'live-only', true))).toBe(false)

    const closed: unknown[] = []
    const client = {
      getDaemonIdentity: () => ({ providerRelay: true, pid: 1 }),
      onEvent: () => () => {},
      onDisconnected: () => () => {},
      request: async (type: string, payload: unknown) => {
        if (type === 'relayClose') {
          closed.push(payload)
        }
        return type === 'relayList'
          ? {
              relays: [
                ended('c', 'live-only', true),
                ended('d', 'live-only', false),
                // An integration this build can't reattach is ended; a daemon that names none isn't.
                { ...ended('f', 'other', false), exit: null },
                { ...ended('e', 'live-only', false), exit: null, agent: undefined }
              ]
            }
          : {}
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the inventory calls only these members
    await listKeptProviderRelays(async () => [client as unknown as DaemonClient])
    await new Promise((resolve) => setImmediate(resolve))
    // Only the relay this build can't reattach is ended at launch; the rest wait for their chats.
    expect(closed).toEqual([{ relayId: 'r-f' }])
  })
})

describe("a chat's unknown run verdict", () => {
  it('comes only from the newest ask that started after the last close, deletion or new run', () => {
    // A starts, the chat closes, B starts and answers gone, then A answers unknown.
    const a = beginProviderRelayRunAsk('c')
    forgetProviderRelayRunVerdict('c')
    const b = beginProviderRelayRunAsk('c')
    noteProviderRelayRunVerdict('c', b, 'gone')
    noteProviderRelayRunVerdict('c', a, 'unknown')
    expect(providerRelayRunUnknown('c')).toBe(false)

    const c = beginProviderRelayRunAsk('c')
    noteProviderRelayRunVerdict('c', c, 'unknown')
    expect(providerRelayRunUnknown('c')).toBe(true)
    const thrown = beginProviderRelayRunAsk('c')
    noteProviderRelayRunVerdict('c', thrown, null)
    expect(providerRelayRunUnknown('c')).toBe(true)

    // A conclusive answer is never undone by an unknown from an ask already in flight.
    const answer = beginProviderRelayRunAsk('c')
    const slow = beginProviderRelayRunAsk('c')
    noteProviderRelayRunVerdict('c', answer, 'kept')
    noteProviderRelayRunVerdict('c', slow, 'unknown')
    expect(providerRelayRunUnknown('c')).toBe(false)
    const after = beginProviderRelayRunAsk('c')
    noteProviderRelayRunVerdict('c', after, 'unknown')
    expect(providerRelayRunUnknown('c')).toBe(true)

    const late = beginProviderRelayRunAsk('c')
    dropListedProviderRelay('c')
    noteProviderRelayRunVerdict('c', late, 'unknown')
    expect(providerRelayRunUnknown('c')).toBe(false)
  })
})
