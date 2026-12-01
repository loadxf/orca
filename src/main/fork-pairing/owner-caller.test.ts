// Decision 40: where Orca has its window, only that window and a phone marked as the owner's there
// pass an owner-only check. A paired desktop, a phone it registered and an unmarked phone fail them all.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import type { RpcCallerIdentity } from '../runtime/rpc/callers/rpc-caller-identity'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { ownerOnly } from '../runtime/rpc/methods/bots-caller-gates'
import { assertBotGroupOwner } from '../runtime/rpc/methods/bot-groups'
import { isPersonCaller } from '../runtime/rpc/methods/orchestration/access/worker-approval-access'
import { resolveForkCaller } from '../fork-bots/fork-caller'
import type { DeviceEntry } from '../runtime/rpc/server/pairing/device-entry'
import { deviceTypedAsOwner, applyWindowOwnerRule } from './owner-rule'
import { isMarkedPhone, markYourPhone } from './your-phone-marks'
import { phoneMayBeYours } from './your-phone-ipc'

let store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

const device = (deviceId: string, agent?: true): RpcCallerIdentity => ({
  kind: 'paired-device',
  deviceId,
  ...(agent ? { agent } : {})
})

/** Each owner-only check, as true when it lets the caller through. */
function passes(caller: RpcCallerIdentity): Record<string, boolean> {
  const allowed = (check: () => unknown): boolean => {
    try {
      check()
      return true
    } catch {
      return false
    }
  }
  return {
    ownerOnly: allowed(() => ownerOnly({ caller }, 'refused')),
    forkGated: allowed(() => {
      if (resolveForkCaller('bots.fork.setDefaultComputer', {}, caller).kind !== 'owner') {
        throw new Error('not the owner')
      }
    }),
    workerApproval: isPersonCaller({ caller, clientKind: 'mobile' }),
    groupRoom: allowed(() => assertBotGroupOwner({ caller })),
    typedTurn:
      caller.kind === 'desktop' ||
      (caller.kind === 'paired-device' &&
        deviceTypedAsOwner(
          caller.agent
            ? { by: 'agent', deviceId: caller.deviceId, own: true }
            : { by: 'device', deviceId: caller.deviceId, own: true }
        ))
  }
}

const everyCheck = (value: boolean) => ({
  ownerOnly: value,
  forkGated: value,
  workerApproval: value,
  groupRoom: value,
  typedTurn: value
})

const row = (deviceId: string, extra: Partial<DeviceEntry> = {}): DeviceEntry => ({
  deviceId,
  name: deviceId,
  scope: 'mobile',
  pairedAt: 1,
  lastSeenAt: 2,
  ...extra
})

describe('who counts as the owner where Orca has its window', () => {
  beforeEach(() => {
    store = ForkStore.inMemory()
    applyWindowOwnerRule(isMarkedPhone)
    markYourPhone('marked-phone', true)
  })
  afterEach(() => applyWindowOwnerRule(null))

  it('lets only the window and a marked phone through every owner-only check', () => {
    expect(passes(DESKTOP_RPC_CALLER)).toEqual(everyCheck(true))
    expect(passes(device('marked-phone'))).toEqual(everyCheck(true))
    // A paired desktop on the owner's own account, an unmarked phone, a phone a desktop registered.
    for (const caller of [
      device('paired-desktop'),
      device('unmarked-phone'),
      device('kid-phone')
    ]) {
      expect(passes(caller)).toEqual(everyCheck(false))
    }
    // An agent's CLI, here or over the marked phone's pairing.
    expect(passes(LOCAL_CLI_RPC_CALLER)).toEqual(everyCheck(false))
    expect(passes(device('marked-phone', true))).toEqual(everyCheck(false))
  })

  it('never lets a phone a paired computer added, or made the link for, be marked', () => {
    expect(phoneMayBeYours(row('paired-here'))).toBe(true)
    expect(phoneMayBeYours(row('kid-phone', { parentDeviceId: 'paired-desktop' }))).toBe(false)
    expect(phoneMayBeYours(row('linked-phone', { createdByDeviceId: 'paired-desktop' }))).toBe(
      false
    )
    expect(phoneMayBeYours(row('desktop', { scope: 'runtime' }))).toBe(false)
  })

  it('stops counting a phone once it is unmarked', () => {
    markYourPhone('marked-phone', false)
    expect(passes(device('marked-phone'))).toEqual(everyCheck(false))
  })
})
