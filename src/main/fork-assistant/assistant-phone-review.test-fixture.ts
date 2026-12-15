import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { testState } from '../persistence/persistence-test-harness'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import { isMarkedDevice, markYourDevice } from '../fork-pairing/your-device-marks'
import { DeviceRegistry } from '../runtime/rpc/server/pairing/device-registry'
import { RuntimeRpcLifecycle } from '../runtime/rpc/server/runtime-rpc-lifecycle'
import { runtime } from './assistant-owner-chat-rpc.test-fixture'

class TestPhoneTransport extends RuntimeRpcLifecycle {
  readonly registry: DeviceRegistry

  constructor(path: string) {
    super({ runtime, userDataPath: path })
    this.registry = new DeviceRegistry(path)
    this.deviceRegistry = this.registry
  }

  async request(method: string, deviceToken: string, fields: Record<string, unknown> = {}) {
    const response = Promise.withResolvers<unknown>()
    await this.handleWebSocketMessage(
      JSON.stringify({
        ...fields,
        id: randomUUID(),
        method,
        deviceToken
      }),
      (frame) => response.resolve(JSON.parse(frame)),
      () => true
    )
    return response.promise
  }

  read(deviceToken: string, fields?: Record<string, unknown>) {
    return this.request('bots.desktopReview.pending', deviceToken, fields)
  }
}

export function openPhoneReviewFixture() {
  const server = new TestPhoneTransport(join(testState.dir, 'phone-review'))
  const owner = server.registry.addDevice('Owner phone', 'mobile')
  applyWindowOwnerRule(isMarkedDevice)
  markYourDevice(owner.deviceId, true)
  return { server, owner, read: () => server.read(owner.token) }
}
