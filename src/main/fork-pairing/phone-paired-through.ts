import type { PhonePairedThrough } from '../../shared/fork-pairing/phone-paired-through'
import type { DeviceEntry } from '../runtime/rpc/server/pairing/device-entry'

/** Undefined for a phone paired from this Orca; otherwise the paired computer it came through. */
export function phonePairedThrough(
  phone: DeviceEntry,
  devices: readonly DeviceEntry[]
): PhonePairedThrough | undefined {
  const via = phone.parentDeviceId ?? phone.createdByDeviceId
  if (via === undefined) {
    return undefined
  }
  const computer = devices.find((device) => device.deviceId === via)?.name ?? via
  return {
    kind: phone.parentDeviceId !== undefined ? 'added-by-computer' : 'link-from-computer-terminal',
    computer
  }
}
