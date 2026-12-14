// Needs me's items through its real hook and item reads: each bot's newest read stands, as it comes.
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { makeTestBotItem } from '../../../../src/shared/bots/bot-item.test-fixture'
import {
  createFakeRpcClient,
  type FakeRpcClient
} from '../../mobile-web-shell/test-support/bridge-host-test-fakes'
import { useNeedsMeItems } from './use-needs-me-items'

vi.mock('expo-router', () => ({ useFocusEffect: () => {}, useRouter: () => ({}) }))
vi.mock('react-native', () => ({
  Alert: { alert: () => {} },
  I18nManager: { isRTL: false },
  NativeModules: {},
  Platform: { OS: 'web', select: (options: { web?: unknown; default?: unknown }) => options.web }
}))
vi.mock('../../transport/connection/client-context', () => ({ useRpcClientContext: () => [] }))

const HOST = 'desk'
const now = Date.parse('2026-12-14T08:00:00Z')
const item = (number: number) =>
  makeTestBotItem(number, {
    status: 'needs_you',
    createdAt: now - 10_000,
    lastActivityAt: now - number * 1000
  })
const botRow = (botId: string) => ({
  kind: 'bot',
  key: `${HOST}\nbot:${botId}`,
  pairedHostId: HOST,
  executionHost: 'local',
  offline: false,
  needsYou: 1,
  itemsNeedingYou: 1,
  bot: { id: botId, name: botId, folderWorkspaceId: `home-${botId}` }
})

let shown: readonly { item: { uid: string } }[] = []
let renderer: ReactTestRenderer | null = null

function Harness(props: { rows: unknown[]; readAt: number; client: FakeRpcClient }) {
  const data = {
    bots: { rows: props.rows },
    botsByHost: { [HOST]: { readAt: props.readAt } },
    allClients: [{ hostId: HOST, client: props.client }],
    hostStates: { [HOST]: 'connected' }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the rows carry every field the hook reads; Home's other data it never touches.
  shown = useNeedsMeItems(data as never, true)
  return null
}

/** Draws Needs me as Home's latest bots read at `readAt` lists `rows`. */
async function draw(client: FakeRpcClient, rows: unknown[], readAt: number) {
  await act(async () => {
    const next = createElement(Harness, { rows, readAt, client })
    if (renderer) {
      renderer.update(next)
    } else {
      renderer = create(next)
    }
  })
}

async function answer(client: FakeRpcClient, at: number, items: ReturnType<typeof item>[]) {
  await act(async () =>
    client.requests[at]?.resolve({
      id: String(at),
      ok: true,
      result: { items, counts: {}, seenEventId: 'e1' }
    })
  )
}

const uids = () => shown.map((entry) => entry.item.uid)

beforeEach(() => {
  // Only the clock the stale check reads is fixed; the host's answers still settle as promises.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
})

afterEach(async () => {
  await act(async () => renderer?.unmount())
  renderer = null
  vi.useRealTimers()
})

it('reads again on each bots read, at the same count, and after a failed read', async () => {
  const client = createFakeRpcClient()
  await draw(client, [botRow('ada')], 1)
  await act(async () => client.requests[0]?.reject(new Error('dropped')))
  expect(uids()).toEqual([])
  await draw(client, [botRow('ada')], 2)
  await answer(client, 1, [item(1)])
  expect(uids()).toEqual(['uid-1'])
  // One item closed and another came to need the owner: still one.
  await draw(client, [botRow('ada')], 3)
  await answer(client, 2, [item(2)])
  expect(uids()).toEqual(['uid-2'])
})

it('shows each bot’s answer as it comes, and drops a bot no longer listed', async () => {
  const client = createFakeRpcClient()
  await draw(client, [botRow('ada'), botRow('bo')], 1)
  await answer(client, 1, [item(2)])
  expect(uids()).toEqual(['uid-2'])
  await answer(client, 0, [item(1)])
  expect(uids()).toEqual(['uid-1', 'uid-2'])
  // Ada left the list while Bo's next read is still out.
  await draw(client, [botRow('bo')], 2)
  expect(uids()).toEqual(['uid-2'])
})
