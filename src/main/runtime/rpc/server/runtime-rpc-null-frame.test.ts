import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { WebSocket } from 'ws'
import { RuntimeRpcLifecycle } from './runtime-rpc-lifecycle'
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { DeviceRegistry } from './pairing/device-registry'
import type { E2EEKeypair } from './pairing/e2ee-keypair'
import type { AuthenticatedMobileSocket } from '../mobile/mobile-socket-wiring'

class HarnessRpcServer extends RuntimeRpcLifecycle {
  public throwOnNextWsMessage = false

  dispatchWs(rawMessage: string, reply: (response: string) => void) {
    return this.handleWebSocketMessage(rawMessage, reply, () => true)
  }

  parseUnix(rawMessage: string) {
    return this.parseAndAuth(rawMessage)
  }

  wiring(deviceRegistry: DeviceRegistry, keypair: E2EEKeypair) {
    return this.ensureMobileSocketWiring(deviceRegistry, keypair)
  }

  inFlight(): number {
    return this.clientRequestsInFlight
  }

  protected override async handleWebSocketMessage(
    rawMessage: string,
    reply: (response: string) => void,
    sendBinary: Parameters<RuntimeRpcLifecycle['handleWebSocketMessage']>[2],
    wsTransport?: Parameters<RuntimeRpcLifecycle['handleWebSocketMessage']>[3],
    ws?: Parameters<RuntimeRpcLifecycle['handleWebSocketMessage']>[4],
    authenticatedDeviceToken?: string | null,
    authenticatedSocket?: AuthenticatedMobileSocket
  ): Promise<void> {
    if (this.throwOnNextWsMessage) {
      this.throwOnNextWsMessage = false
      throw new Error('simulated_dispatch_boom')
    }
    return super.handleWebSocketMessage(
      rawMessage,
      reply,
      sendBinary,
      wsTransport,
      ws,
      authenticatedDeviceToken,
      authenticatedSocket
    )
  }
}

function createServer(): HarnessRpcServer {
  const userDataPath = join(process.cwd(), '.vitest-unused-null-frame')
  const runtimeStub: Pick<
    OrcaRuntimeService,
    'getRuntimeId' | 'configureNotificationDismissalStore'
  > = {
    getRuntimeId: () => 'rt-null-test',
    configureNotificationDismissalStore: () => {}
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: HarnessRpcServer only calls getRuntimeId and configureNotificationDismissalStore on runtime in this test.
  const runtime = runtimeStub as unknown as OrcaRuntimeService
  return new HarnessRpcServer({ runtime, userDataPath, methods: [] })
}

describe('JSON null and non-object RPC frames', () => {
  it('returns bad_request instead of throwing TypeError on WebSocket and Unix transports', async () => {
    const server = createServer()

    for (const raw of ['null', '123', '"hello"', 'true', '[]']) {
      const wsReplies: string[] = []
      await expect(server.dispatchWs(raw, (msg) => wsReplies.push(msg))).resolves.toBeUndefined()
      expect(wsReplies).toHaveLength(1)
      expect(JSON.parse(wsReplies[0]!)).toMatchObject({
        id: 'unknown',
        ok: false,
        error: { code: 'bad_request' }
      })

      const unixParsed = server.parseUnix(raw)
      expect('error' in unixParsed).toBe(true)
      if ('error' in unixParsed) {
        expect(unixParsed.error).toMatchObject({
          id: 'unknown',
          ok: false,
          error: { code: 'bad_request' }
        })
      }
    }
  })

  it('catches unexpected onText rejections in RuntimeRpcLifecycle without emitting unhandledRejection', async () => {
    const server = createServer()
    server.throwOnNextWsMessage = true

    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason)
    }
    process.on('unhandledRejection', onUnhandled)
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: invoking onText directly does not touch deviceRegistry.
      const deviceRegistry = {} as DeviceRegistry
      const wiring = server.wiring(deviceRegistry, {
        publicKey: new Uint8Array(32),
        secretKey: new Uint8Array(32),
        publicKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
      })
      const replies: string[] = []
      const onText = wiring['onText']
      const socket: AuthenticatedMobileSocket = {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: handleWebSocketMessage throws before touching socket.ws.
        ws: {} as WebSocket,
        connectionId: 'conn-1',
        transcriptHashB64: null,
        transport: { transport: 'direct' },
        clientCapabilities: [],
        device: {
          deviceId: 'dev-1',
          clientId: 'tok-1',
          deviceToken: 'tok-1',
          scope: 'mobile',
          callerFingerprint: 'fp-1',
          credentialRevision: 0
        }
      }

      try {
        onText(
          socket,
          '{"id":"req-boom","method":"status.get"}',
          (msg) => replies.push(msg),
          () => true
        )
        await vi.waitFor(() => {
          expect(replies).toHaveLength(1)
        })
        await new Promise((resolve) => setTimeout(resolve, 0))

        expect(unhandled).toEqual([])
        expect(server.inFlight()).toBe(0)
        expect(replies).toHaveLength(1)
        expect(JSON.parse(replies[0]!)).toMatchObject({
          id: 'req-boom',
          ok: false,
          error: { code: 'internal_error', message: 'simulated_dispatch_boom' }
        })
      } finally {
        wiring.dispose()
      }
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })
})
