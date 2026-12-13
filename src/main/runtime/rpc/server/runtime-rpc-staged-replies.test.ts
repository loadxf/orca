import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RuntimeRpcStagedReplies } from './runtime-rpc-staged-replies'
import { readRuntimeRpcStagedReply } from '../../../../shared/remote-runtime/requests/runtime-rpc-staged-reply-read'
import {
  RUNTIME_RPC_READ_STAGED_REPLY_METHOD,
  RUNTIME_RPC_STAGED_REPLY_CLIENT_CAPABILITY,
  RUNTIME_RPC_STAGED_REPLY_PART_CHARS
} from '../../../../shared/remote-runtime/rpc/runtime-rpc-staged-reply'
import type { WebSocket } from 'ws'
import { RuntimeRpcWebSocketDispatch } from './runtime-rpc-websocket-dispatch'
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { DeviceEntry } from './pairing/device-entry'
import { devicePrincipalOf } from './pairing/device-principal'
import type { AuthenticatedMobileSocket } from '../mobile/mobile-socket-wiring'
import type { MobileDesktopRelay } from '../../mobile-desktop-relay/mobile-desktop-relay'

class HarnessWebSocketDispatch extends RuntimeRpcWebSocketDispatch {
  setRelay(relay: MobileDesktopRelay): void {
    this.mobileDesktopRelay = relay
  }

  setDevice(device: DeviceEntry): void {
    const registry: Pick<
      NonNullable<typeof this.deviceRegistry>,
      'resolveAuthenticatedPrincipal' | 'validateToken'
    > = {
      resolveAuthenticatedPrincipal: () => device,
      validateToken: () => device
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: handleWebSocketMessage only calls resolveAuthenticatedPrincipal and validateToken on deviceRegistry.
    this.deviceRegistry = registry as unknown as NonNullable<typeof this.deviceRegistry>
  }

  stageLocal(deviceId: string, text: string): string {
    return this['stagedReplies'].stage(deviceId, text, Buffer.byteLength(text))!.replyId
  }

  dispatchWs(
    rawMessage: string,
    reply: (response: string) => void,
    socket: AuthenticatedMobileSocket
  ) {
    return this.handleWebSocketMessage(
      rawMessage,
      reply,
      () => true,
      undefined,
      undefined,
      socket.device.deviceToken ?? null,
      socket
    )
  }
}

describe('staged RPC replies', () => {
  it('hands the asking device back the exact reply, and no other device', async () => {
    const replies = new RuntimeRpcStagedReplies(() => 'rt')
    // A surrogate pair straddles the first part boundary; quotes and escapes ride along.
    const reply = (data: string) => ({
      id: 'r1',
      ok: true as const,
      result: { data },
      _meta: { runtimeId: 'rt' }
    })
    const prefix = JSON.stringify(reply('')).indexOf('""') + 1
    const pad = 'a'.repeat(RUNTIME_RPC_STAGED_REPLY_PART_CHARS - 1 - prefix)
    const original = reply(`${pad}😀"\\\n${'b'.repeat(RUNTIME_RPC_STAGED_REPLY_PART_CHARS)}`)
    const text = JSON.stringify(original)
    expect(text.charCodeAt(RUNTIME_RPC_STAGED_REPLY_PART_CHARS - 1)).toBe(0xd83d)
    const handle = replies.stage('phone-a', text, Buffer.byteLength(text))!

    expect(replies.read('phone-b', handle.replyId, 0)).toBeNull()
    const staged = {
      id: 'r1',
      ok: false as const,
      error: { code: 'reply_staged', message: '', data: handle }
    }
    const read = await readRuntimeRpcStagedReply(staged, async ({ replyId, offset }) => {
      const part = replies.read('phone-a', replyId, offset)
      expect(part).not.toBeNull()
      expect(part!.isWellFormed()).toBe(true)
      return { id: 'p', ok: true, result: { text: part! }, _meta: { runtimeId: 'rt' } }
    })

    expect(read).toEqual(original)
    expect(replies.read('phone-a', handle.replyId, 0)).toBeNull()
  })

  it('routes rpc.readStagedReply to MobileDesktopRelay for paired servers while keeping local staged reads local', async () => {
    const userDataPath = join(process.cwd(), '.vitest-unused-staged-relay')
    const runtimeStub: Pick<
      OrcaRuntimeService,
      'getRuntimeId' | 'configureNotificationDismissalStore'
    > = {
      getRuntimeId: () => 'rt-desktop',
      configureNotificationDismissalStore: () => {}
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: HarnessWebSocketDispatch only calls getRuntimeId and configureNotificationDismissalStore on runtime in this test.
    const runtime = runtimeStub as unknown as OrcaRuntimeService
    const dispatch = new HarnessWebSocketDispatch({ runtime, userDataPath, methods: [] })
    const device: DeviceEntry = {
      deviceId: 'phone-1',
      name: 'Phone',
      token: 'tok-phone-1',
      scope: 'mobile',
      pairedAt: 1,
      lastSeenAt: 1
    }
    dispatch.setDevice(device)
    const forwarded: { environmentId: string; method: string; id: string }[] = []
    const relayStub: Pick<MobileDesktopRelay, 'localRequestFor' | 'forward'> = {
      localRequestFor: () => null,
      forward: async (phone, environmentId, request) => {
        forwarded.push({ environmentId, method: request.method, id: request.id })
        phone.reply(
          JSON.stringify({
            id: request.id,
            ok: true,
            result: { text: '{"id":"r0","ok":true,"result":{"from":"server"}}' },
            _meta: { runtimeId: 'rt-server' }
          })
        )
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: handleWebSocketMessage only calls localRequestFor and forward on mobileDesktopRelay in this test.
    dispatch.setRelay(relayStub as unknown as MobileDesktopRelay)
    const socket: AuthenticatedMobileSocket = {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: staged reply dispatch does not touch socket.ws.
      ws: {} as WebSocket,
      connectionId: 'conn-phone-1',
      transcriptHashB64: null,
      transport: { transport: 'direct' },
      clientCapabilities: [RUNTIME_RPC_STAGED_REPLY_CLIENT_CAPABILITY],
      device: {
        ...devicePrincipalOf(device),
        deviceToken: device.token
      }
    }

    // 1. Relayed read targeting paired server runtime:env-1 must forward, never return local not_found.
    const relayedReplies: string[] = []
    await dispatch.dispatchWs(
      JSON.stringify({
        id: 'read-remote',
        method: RUNTIME_RPC_READ_STAGED_REPLY_METHOD,
        executionHost: 'runtime:env-1',
        params: { replyId: 'remote-reply-1', offset: 0 }
      }),
      (frame) => relayedReplies.push(frame),
      socket
    )
    expect(forwarded).toEqual([
      { environmentId: 'env-1', method: RUNTIME_RPC_READ_STAGED_REPLY_METHOD, id: 'read-remote' }
    ])
    expect(JSON.parse(relayedReplies[0]!)).toMatchObject({
      id: 'read-remote',
      ok: true,
      result: { text: '{"id":"r0","ok":true,"result":{"from":"server"}}' }
    })

    // 2. Direct / local staged reply must still be answered locally without relaying.
    const localText = '{"id":"local-0","ok":true,"result":{"from":"desktop"}}'
    const localReplyId = dispatch.stageLocal(device.deviceId, localText)
    const localReplies: string[] = []
    await dispatch.dispatchWs(
      JSON.stringify({
        id: 'read-local',
        method: RUNTIME_RPC_READ_STAGED_REPLY_METHOD,
        params: { replyId: localReplyId, offset: 0 }
      }),
      (frame) => localReplies.push(frame),
      socket
    )
    expect(forwarded).toHaveLength(1)
    expect(JSON.parse(localReplies[0]!)).toMatchObject({
      id: 'read-local',
      ok: true,
      result: { text: localText }
    })
  })
})
