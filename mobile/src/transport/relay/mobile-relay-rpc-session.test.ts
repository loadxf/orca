import { afterEach, describe, expect, it, vi } from 'vitest'
import nacl from 'tweetnacl'
import {
  encodeMobileE2EEV2Transcript,
  validateMobileE2EEV2Handshake,
  type MobileE2EEV2Hello,
  type MobileE2EEV2Ready
} from '../../../../src/shared/remote-runtime/e2ee/mobile-e2ee-v2-contract'
import {
  openMobileE2EEV2Frame,
  sealMobileE2EEV2Frame
} from '../../../../src/shared/remote-runtime/e2ee/mobile-e2ee-v2-framing'
import { derivePairedE2EEV2KeySchedule } from '../../../../src/shared/remote-runtime/e2ee/paired-e2ee-v2-key-schedule'
import type { MobileRelayEndpoint } from '../../../../src/shared/remote-runtime/relay/mobile-relay-credential-contract'
import type { ConnectionLogEntry } from '../../diagnostics/connection/connection-log-types'
import type { ConnectionState } from '../connection/connection-state'
import { deriveSharedKey } from '../encryption/e2ee'
import { connectMobileRelayRpcSession } from './mobile-relay-rpc-session'

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }))
vi.mock('expo-crypto', () => ({
  getRandomBytes: (length: number) => new Uint8Array(length).fill(7)
}))

const RELAY_HOST_ID = 'AbCdEf0123_-xyZ9'
const RESUME_CONFIRM_REQ_ID = 'resume-req-1'
const RELAY_ENDPOINT: MobileRelayEndpoint = {
  v: 1,
  directorUrl: 'https://director.relay.example',
  cellUrl: 'https://cell.relay.example',
  assignmentEpoch: 1,
  relayHostId: RELAY_HOST_ID,
  e2eeFraming: 2
}

type FakeSocket = {
  readonly OPEN: number
  readyState: number
  bufferedAmount: number
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onerror: ((event: unknown) => void) | null
  onclose: ((event: { code: number; reason: string }) => void) | null
  send: (data: string | Uint8Array) => void
  close: (code?: number, reason?: string) => void
}

function createRelayPeerHarness() {
  const desktop = nacl.box.keyPair.fromSecretKey(new Uint8Array(32).fill(11))
  let schedule: ReturnType<typeof derivePairedE2EEV2KeySchedule> | null = null
  let transcriptHashB64 = ''
  let inboundCounter = 0n
  let outboundCounter = 0n
  let phase: 'await-relay-auth' | 'await-e2ee-hello' | 'await-e2ee-auth' | 'rpc' =
    'await-relay-auth'
  const rpcRequests: Array<{ id: number; method: string; params: unknown }> = []

  const socket: FakeSocket = {
    OPEN: 1,
    readyState: 1,
    bufferedAmount: 0,
    onopen: null,
    onmessage: null,
    onerror: null,
    onclose: null,
    send(data) {
      if (typeof data !== 'string') {
        return
      }
      if (phase === 'await-relay-auth') {
        phase = 'await-e2ee-hello'
        socket.onmessage?.({
          data: JSON.stringify({
            type: 'relay-hello',
            ok: true,
            credentialKind: 'resume',
            leaseExpiresAt: 500_000,
            acceptedCredentialVersion: 1,
            acceptedAs: 'current',
            resumeExpiresAt: 900_000
          })
        })
        return
      }
      if (phase === 'await-e2ee-hello') {
        const hello: MobileE2EEV2Hello = JSON.parse(data)
        const ready: MobileE2EEV2Ready = {
          type: 'e2ee_ready',
          v: 2,
          desktopPublicKeyB64: Buffer.from(desktop.publicKey).toString('base64'),
          clientNonceB64: hello.clientNonceB64,
          desktopNonceB64: Buffer.from(new Uint8Array(32).fill(13)).toString('base64'),
          selection: { framing: 2, payloadKinds: ['text', 'binary'] },
          context: hello.context
        }
        const handshake = validateMobileE2EEV2Handshake(hello, ready)
        if (!handshake) {
          throw new Error('test E2EE handshake failed')
        }
        const clientPublicKey = new Uint8Array(Buffer.from(hello.clientPublicKeyB64, 'base64'))
        schedule = derivePairedE2EEV2KeySchedule({
          sharedSecret: deriveSharedKey(desktop.secretKey, clientPublicKey),
          transcript: encodeMobileE2EEV2Transcript(handshake),
          clientNonce: handshake.clientNonce,
          desktopNonce: handshake.desktopNonce
        })
        transcriptHashB64 = Buffer.from(schedule.transcriptHash).toString('base64')
        phase = 'await-e2ee-auth'
        socket.onmessage?.({ data: JSON.stringify(ready) })
        return
      }
      if (!schedule) {
        throw new Error('missing E2EE schedule')
      }
      const opened = openMobileE2EEV2Frame({
        frame: new Uint8Array(Buffer.from(data, 'base64')),
        key: schedule.mobileToDesktopKey,
        sessionId: schedule.sessionId,
        direction: 'mobile-to-desktop',
        payloadKind: 'text',
        expectedCounter: inboundCounter++
      })
      if (!opened) {
        throw new Error('failed to decrypt client E2EE frame')
      }
      const plaintext = new TextDecoder().decode(opened)
      if (phase === 'await-e2ee-auth') {
        phase = 'rpc'
        sendDesktopText(
          JSON.stringify({
            type: 'e2ee_authenticated',
            v: 2,
            transcriptHashB64
          })
        )
        return
      }
      const rpc: { id: number; method: string; params: unknown } = JSON.parse(plaintext)
      rpcRequests.push(rpc)
    },
    close() {
      socket.readyState = 3
    }
  }

  function sendDesktopText(plaintext: string): void {
    if (!schedule) {
      throw new Error('missing E2EE schedule')
    }
    const frame = Buffer.from(
      sealMobileE2EEV2Frame({
        payload: new TextEncoder().encode(plaintext),
        key: schedule.desktopToMobileKey,
        sessionId: schedule.sessionId,
        direction: 'desktop-to-mobile',
        payloadKind: 'text',
        counter: outboundCounter++
      })
    ).toString('base64')
    socket.onmessage?.({ data: frame })
  }

  function sendResumeConfirmation(id: number): void {
    sendDesktopText(
      JSON.stringify({
        id,
        ok: true,
        result: {
          v: 1,
          relay: RELAY_ENDPOINT,
          resumeConfirmation: {
            v: 1,
            reqId: RESUME_CONFIRM_REQ_ID,
            currentVersion: 1,
            acceptedAs: 'current',
            renewed: true,
            resumeExpiresAt: 1_234_567
          }
        }
      })
    )
  }

  return {
    desktopPublicKeyB64: Buffer.from(desktop.publicKey).toString('base64'),
    socket,
    createSocket: (): WebSocket =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: FakeSocket implements the WebSocket surface exercised by MobileRelayE2eeLink
      socket as unknown as WebSocket,
    rpcRequests,
    sendDesktopText,
    sendResumeConfirmation,
    triggerOpen: () => socket.onopen?.(),
    triggerRemoteClose: (code = 1006, reason = 'link dropped') => {
      socket.readyState = 3
      socket.onclose?.({ code, reason })
    }
  }
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve()
  }
}

describe('connectMobileRelayRpcSession confirmResume close/fail race', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays disconnected and does not start liveness watchdog when closed while capsPromise is pending', async () => {
    vi.useFakeTimers()
    const peer = createRelayPeerHarness()
    const states: ConnectionState[] = []
    const logs: ConnectionLogEntry[] = []
    const session = connectMobileRelayRpcSession({
      relay: RELAY_ENDPOINT,
      resumeToken: 'resume-token',
      resumeCredentialVersion: 1,
      resumeConfirmReqId: RESUME_CONFIRM_REQ_ID,
      deviceToken: 'device-token',
      desktopPublicKeyB64: peer.desktopPublicKeyB64,
      requestTimeoutMs: 5_000,
      createSocket: peer.createSocket,
      onLog: (entry) => logs.push(entry)
    })
    session.onStateChange((next) => states.push(next))

    peer.triggerOpen()
    await flushMicrotasks()

    const endpointsReq = peer.rpcRequests.find((r) => r.method === 'pairing.getEndpoints')
    const capsReq = peer.rpcRequests.find((r) => r.method === 'runtime.clientCapabilities.update')
    expect(endpointsReq).toBeDefined()
    expect(capsReq).toBeDefined()

    // Reply ONLY to pairing.getEndpoints so confirmResume suspends on await capsPromise.
    peer.sendResumeConfirmation(endpointsReq!.id)
    await flushMicrotasks()
    expect(session.getState()).toBe('handshaking')

    // Close the session while capsPromise is still pending.
    session.close()
    await flushMicrotasks()

    expect(session.getState()).toBe('disconnected')
    expect(states).toEqual(['handshaking', 'disconnected'])
    expect(session.getLastConnectedAt()).toBeNull()
    expect(session.getResumeConfirmation()).toBeNull()

    // Advance past idle probe + missed probe timeouts; no watchdog timer may be alive.
    await vi.advanceTimersByTimeAsync(35_000)
    expect(logs.filter((entry) => entry.code === 'liveness-timeout')).toEqual([])
    expect(session.getState()).toBe('disconnected')
  })

  it('stays disconnected when socket drops while capsPromise is pending', async () => {
    vi.useFakeTimers()
    const peer = createRelayPeerHarness()
    const states: ConnectionState[] = []
    const logs: ConnectionLogEntry[] = []
    const session = connectMobileRelayRpcSession({
      relay: RELAY_ENDPOINT,
      resumeToken: 'resume-token',
      resumeCredentialVersion: 1,
      resumeConfirmReqId: RESUME_CONFIRM_REQ_ID,
      deviceToken: 'device-token',
      desktopPublicKeyB64: peer.desktopPublicKeyB64,
      requestTimeoutMs: 5_000,
      createSocket: peer.createSocket,
      onLog: (entry) => logs.push(entry)
    })
    session.onStateChange((next) => states.push(next))

    peer.triggerOpen()
    await flushMicrotasks()

    const endpointsReq = peer.rpcRequests.find((r) => r.method === 'pairing.getEndpoints')!
    peer.sendResumeConfirmation(endpointsReq.id)
    await flushMicrotasks()

    // Drop the underlying socket while capsPromise is still pending.
    peer.triggerRemoteClose(1006, 'network lost')
    await flushMicrotasks()

    expect(session.getState()).toBe('disconnected')
    expect(states).toEqual(['handshaking', 'disconnected'])
    expect(session.getFailure()).not.toBeNull()
    expect(session.getLastConnectedAt()).toBeNull()
    expect(session.getResumeConfirmation()).toBeNull()

    await vi.advanceTimersByTimeAsync(35_000)
    expect(logs.filter((entry) => entry.code === 'liveness-timeout')).toEqual([])
  })

  it('still transitions to connected on an open session when capabilities succeed or time out unanswered', async () => {
    vi.useFakeTimers()
    const peer = createRelayPeerHarness()
    const states: ConnectionState[] = []
    const session = connectMobileRelayRpcSession({
      relay: RELAY_ENDPOINT,
      resumeToken: 'resume-token',
      resumeCredentialVersion: 1,
      resumeConfirmReqId: RESUME_CONFIRM_REQ_ID,
      deviceToken: 'device-token',
      desktopPublicKeyB64: peer.desktopPublicKeyB64,
      requestTimeoutMs: 5_000,
      createSocket: peer.createSocket
    })
    session.onStateChange((next) => states.push(next))

    peer.triggerOpen()
    await flushMicrotasks()

    const endpointsReq = peer.rpcRequests.find((r) => r.method === 'pairing.getEndpoints')!
    peer.sendResumeConfirmation(endpointsReq.id)
    await flushMicrotasks()

    // Leave capability advisory unanswered until its request timeout fires on an OPEN session.
    await vi.advanceTimersByTimeAsync(5_000)
    await flushMicrotasks()

    expect(session.getState()).toBe('connected')
    expect(states).toEqual(['handshaking', 'connected'])
    expect(session.getResumeConfirmation()?.resumeExpiresAt).toBe(1_234_567)
    expect(session.getResumeExpiresAt()).toBe(1_234_567)
    expect(session.getLastConnectedAt()).not.toBeNull()

    session.close()
  })
})
