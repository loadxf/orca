import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WebSocket from 'ws'
import type { MobileSocketWiring } from '../../rpc/mobile/mobile-socket-wiring'
import type { RelayAssignment } from '../director/relay-http-client'
import { RelayOriginPool } from './relay-origin-pool'

class FakeControlSocket extends EventEmitter {
  readyState: number = WebSocket.OPEN
  sent: string[] = []

  send(data: string): void {
    this.sent.push(String(data))
  }

  ping(): void {}

  close(): void {
    if (this.readyState === WebSocket.CLOSED) {
      return
    }
    this.readyState = WebSocket.CLOSED
    this.emit('close', 1000)
  }

  terminate(): void {
    this.close()
  }
}

const ASSIGNMENT: RelayAssignment = {
  v: 1,
  cellUrl: 'https://cell-a.example.test',
  assignmentEpoch: 1,
  lease: 'lease-1',
  alternateCellUrls: []
}

const HELLO_ACK = JSON.stringify({
  type: 'host-hello-ack',
  v: 1,
  generation: 1,
  controlResumeSecret: 'A'.repeat(43),
  leaseExpiresAt: 1_900_000_000_000,
  activeConnIds: [],
  pendingConns: []
})

describe('RelayOriginPool.closeNow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('cancels pending drain retry timers so no timer leaks after closeNow()', async () => {
    let controlSocket: FakeControlSocket | null = null
    let fetchCalls = 0
    const mobileSocketWiringStub: Pick<MobileSocketWiring, 'attachTransport'> = {
      attachTransport: () => () => {}
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: RelayOriginPool only calls attachTransport on mobileSocketWiring.
    const mobileSocketWiring = mobileSocketWiringStub as unknown as MobileSocketWiring
    const fetchStub: typeof globalThis.fetch = async () => {
      fetchCalls += 1
      return new Response('{}', { status: 503 })
    }

    const pool = new RelayOriginPool({
      directorUrl: 'https://director.example.test',
      relayHostId: 'host-1',
      identity: {
        userId: 'user-1',
        profileId: 'profile-1',
        organizationId: 'org-1'
      },
      keypair: {
        publicKey: new Uint8Array(32),
        secretKey: new Uint8Array(32),
        publicKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
      },
      appVersion: '1.0.0',
      mobileSocketWiring,
      isCurrent: () => true,
      onStatus: () => {},
      random: () => 0.5,
      fetch: fetchStub,
      createControlSocket: () => {
        const socket = new FakeControlSocket()
        controlSocket = socket
        queueMicrotask(() => {
          socket.emit('open')
          socket.emit('message', Buffer.from(HELLO_ACK), false)
        })
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: RelayControlClient only uses EventEmitter, readyState, send, ping, close, and terminate on the control socket.
        return socket as unknown as WebSocket
      }
    })

    await pool.openInitial(ASSIGNMENT, 'relay-jwt-1')
    expect(pool.hasLiveControl()).toBe(true)

    // Trigger a drain whose director request fails, arming drainRetry's backoff timer.
    controlSocket!.emit(
      'message',
      Buffer.from(JSON.stringify({ type: 'drain', graceMs: 30_000, recovery: 'resolve-director' })),
      false
    )
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchCalls).toBe(1)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    pool.closeNow()
    // Closing the pool must clear every timer (rotation, retirement, AND drainRetry).
    expect(vi.getTimerCount()).toBe(0)

    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(fetchCalls).toBe(1)
  })
})
