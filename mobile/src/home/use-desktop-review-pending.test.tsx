import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, expect, it, vi } from 'vitest'
import {
  createFakeRpcClient,
  rpcSuccess
} from '../mobile-web-shell/test-support/bridge-host-test-fakes'
import type { ConnectionState } from '../transport/connection/connection-state'
import { useDesktopReviewPending } from './use-desktop-review-pending'

const app = vi.hoisted(() => ({ state: 'active', listeners: new Set<(state: string) => void>() }))
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return app.state
    },
    addEventListener: (_event: string, listener: (state: string) => void) => {
      app.listeners.add(listener)
      return { remove: () => app.listeners.delete(listener) }
    }
  }
}))

let root: ReactTestRenderer | undefined
afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  app.state = 'active'
  vi.useRealTimers()
})

function host() {
  let state: ConnectionState = 'connected'
  let generation = 0
  const client = createFakeRpcClient({ getState: () => state, getGeneration: () => generation })
  return {
    client,
    pairingRejected: false,
    connect(next: ConnectionState) {
      state = next
      generation += 1
      client.pushState(next)
    }
  }
}

function view(hosts: ReturnType<typeof host>[]) {
  let pending = false
  function Indicator({ entries }: { entries: ReturnType<typeof host>[] }) {
    pending = useDesktopReviewPending(entries, true)
    return null
  }
  const render = (entries: typeof hosts) => {
    act(() => {
      if (root) {
        root.update(<Indicator entries={entries} />)
      } else {
        root = create(<Indicator entries={entries} />)
      }
    })
  }
  render(hosts)
  return { pending: () => pending, render }
}

it('keeps one ephemeral cue while any current host still needs desktop review', async () => {
  vi.useFakeTimers()
  const a = host()
  const b = host()
  const indicator = view([a, b])
  await act(async () => {
    a.client.requests[0].resolve(rpcSuccess('a', true))
    b.client.requests[0].resolve(rpcSuccess('b', true))
  })
  expect(indicator.pending()).toBe(true)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5_000)
  })
  await act(async () => {
    a.client.requests[1].resolve(rpcSuccess('a', false))
    b.client.requests[1].resolve(rpcSuccess('b', true))
  })
  expect(indicator.pending()).toBe(true)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5_000)
  })
  await act(async () => {
    a.client.requests[2].resolve(rpcSuccess('a', false))
    b.client.requests[2].reject(new Error('Access no longer available'))
  })
  expect(indicator.pending()).toBe(false)
})

it('clears a denied cue and requires a fresh read before showing it again', async () => {
  vi.useFakeTimers()
  const entry = host()
  const { client, connect } = entry
  const indicator = view([entry])
  const tick = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })
  }
  const denied = {
    id: 'denied',
    ok: false,
    error: { code: 'invalid_argument', message: 'Denied' }
  } as const

  await act(async () => client.requests[0].resolve(rpcSuccess('allowed', true)))
  expect(indicator.pending()).toBe(true)
  await tick(5_000)
  await act(async () => client.requests[1].resolve(denied))
  expect(indicator.pending()).toBe(false)
  await tick(59_999)
  expect(client.requests).toHaveLength(2)
  await tick(1)
  await act(async () => client.requests[2].resolve(rpcSuccess('newly marked', true)))
  expect(indicator.pending()).toBe(true)
  await tick(5_000)
  await act(async () => client.requests[3].resolve(denied))
  expect(indicator.pending()).toBe(false)

  act(() => {
    app.listeners.forEach((listener) => listener('background'))
    app.listeners.forEach((listener) => listener('active'))
  })
  const resumed = client.requests[4]
  act(() => connect('reconnecting'))
  act(() => connect('connected'))
  await act(async () => {
    client.requests[5].resolve(rpcSuccess('current', false))
    resumed.resolve(rpcSuccess('retired', true))
  })
  expect(indicator.pending()).toBe(false)
  await tick(5_000)
  await act(async () => client.requests[6].resolve(rpcSuccess('confirmed', true)))
  expect(indicator.pending()).toBe(true)
})

it('ignores displaced reads and rechecks on a new connection and foreground resume', async () => {
  vi.useFakeTimers()
  const a = host()
  const b = host()
  const indicator = view([a])
  const stale = a.client.requests[0]
  act(() => a.connect('reconnecting'))
  act(() => a.connect('connected'))
  await act(async () => {
    a.client.requests[1].resolve(rpcSuccess('current', false))
    stale.resolve(rpcSuccess('stale', true))
  })
  expect(indicator.pending()).toBe(false)

  await act(async () => {
    await vi.advanceTimersByTimeAsync(5_000)
  })
  indicator.render([b])
  await act(async () => {
    a.client.requests[2].resolve(rpcSuccess('removed host', true))
    b.client.requests[0].resolve({
      id: 'old',
      ok: false,
      error: { code: 'method_not_found', message: 'unsupported' }
    })
  })
  expect(indicator.pending()).toBe(false)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10_000)
  })
  expect(b.client.requests).toHaveLength(1)

  act(() => {
    app.state = 'background'
    app.listeners.forEach((listener) => listener(app.state))
    app.state = 'active'
    app.listeners.forEach((listener) => listener(app.state))
  })
  await act(async () => b.client.requests[1].resolve(rpcSuccess('resumed', true)))
  expect(indicator.pending()).toBe(true)
  act(() => b.connect('disconnected'))
  expect(indicator.pending()).toBe(false)
})
