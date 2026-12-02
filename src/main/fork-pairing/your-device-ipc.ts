// Decision 40: marking a phone or a paired computer as the owner's happens only in the Orca window.
// The window's main frame asks, and a native dialog confirms, so script running in the page (an
// add-on) cannot mark one.
import { BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { translateMain } from '../i18n/main-i18n'
import { confirmPluginAction } from '../plugins/consent/plugin-action-confirmation'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { DeviceEntry } from '../runtime/rpc/server/pairing/device-entry'
import { isPairedMobileDevice } from '../runtime/rpc/server/pairing/device-entry'
import type { YourDeviceMarkResult } from '../../shared/fork-pairing/your-device'
import { markYourDevice } from './your-device-marks'

/** A phone or computer that paired with a link this Orca made, and has connected. Not a phone a
 *  paired computer registered, nor anything paired with a link made in a terminal that computer
 *  opened (that computer held its credential), nor a browser's session-only key. */
export function deviceMayBeYours(device: DeviceEntry): boolean {
  const paired =
    device.scope === 'mobile'
      ? isPairedMobileDevice(device)
      : device.scope === 'runtime' && device.lastSeenAt > 0 && device.ephemeral !== true
  return paired && device.parentDeviceId === undefined && device.createdByDeviceId === undefined
}

function question(device: DeviceEntry): { message: string; detail: string } {
  if (device.scope === 'mobile') {
    return {
      message: translateMain(
        'fork.pairing.yourDevice.phoneMessage',
        'Mark {{name}} as your phone?',
        { name: device.name }
      ),
      detail: translateMain(
        'fork.pairing.yourDevice.phoneDetail',
        'Orca will treat what is done on it as done by you: changing bots’ settings, answering their cards and approving their requests. Do this only for a phone you carry.'
      )
    }
  }
  return {
    message: translateMain(
      'fork.pairing.yourDevice.computerMessage',
      'Mark {{name}} as your computer?',
      { name: device.name }
    ),
    detail: translateMain(
      'fork.pairing.yourDevice.computerDetail',
      'Orca will treat what is done in that computer’s Orca window as done by you here. Its link is kept in a file on that computer, so any program running there, bots included, could use it to act as you here. Do this only for a computer where you trust everything that runs.'
    )
  }
}

export function registerYourDeviceHandler(
  ipc: IpcHandleRegistrar,
  devices: () => readonly DeviceEntry[] | null
): void {
  ipc.handle(
    'mobile:setDeviceYours',
    async (
      event: IpcMainInvokeEvent,
      args: { deviceId: string; yours: boolean }
    ): Promise<YourDeviceMarkResult> => {
      if (event.senderFrame !== event.sender.mainFrame) {
        return { marked: false, reason: 'not-the-window' }
      }
      const device = devices()?.find((entry) => entry.deviceId === args.deviceId)
      if (!device || !deviceMayBeYours(device)) {
        return { marked: false, reason: 'not-eligible' }
      }
      if (args.yours) {
        const { answer } = await confirmPluginAction(BrowserWindow.fromWebContents(event.sender), {
          ...question(device),
          confirmLabel: translateMain('fork.pairing.yourDevice.confirm', 'Mark as mine')
        })
        if (answer !== 'allowed') {
          return { marked: false, reason: answer === 'cancelled' ? 'declined' : 'not-the-window' }
        }
      }
      markYourDevice(device.deviceId, args.yours)
      return { marked: true }
    }
  )
}
