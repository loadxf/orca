// Decision 40: marking a phone as the owner's happens only in the Orca window. The window's main
// frame asks, and a native dialog confirms, so script running in the page (an add-on) cannot mark one.
import { BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { translateMain } from '../i18n/main-i18n'
import { confirmPluginAction } from '../plugins/consent/plugin-action-confirmation'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { DeviceEntry } from '../runtime/rpc/server/pairing/device-entry'
import { isPairedMobileDevice } from '../runtime/rpc/server/pairing/device-entry'
import type { YourPhoneMarkResult } from '../../shared/fork-pairing/your-phone'
import { markYourPhone } from './your-phone-marks'

/** A phone paired here: one a paired computer registered, or made the link for, held that
 *  computer's copy of its credential, so it can never count as the owner. */
export function phoneMayBeYours(phone: DeviceEntry): boolean {
  return (
    isPairedMobileDevice(phone) &&
    phone.parentDeviceId === undefined &&
    phone.createdByDeviceId === undefined
  )
}

export function registerYourPhoneHandler(
  ipc: IpcHandleRegistrar,
  devices: () => readonly DeviceEntry[] | null
): void {
  ipc.handle(
    'mobile:setPhoneYours',
    async (
      event: IpcMainInvokeEvent,
      args: { deviceId: string; yours: boolean }
    ): Promise<YourPhoneMarkResult> => {
      if (event.senderFrame !== event.sender.mainFrame) {
        return { marked: false, reason: 'not-the-window' }
      }
      const phone = devices()?.find((device) => device.deviceId === args.deviceId)
      if (!phone || !phoneMayBeYours(phone)) {
        return { marked: false, reason: 'not-eligible' }
      }
      if (args.yours) {
        const { answer } = await confirmPluginAction(BrowserWindow.fromWebContents(event.sender), {
          message: translateMain(
            'fork.pairing.yourPhone.confirmMessage',
            'Mark {{phone}} as your phone?',
            { phone: phone.name }
          ),
          detail: translateMain(
            'fork.pairing.yourPhone.confirmDetail',
            'Orca will treat what is done on it as done by you: changing bots’ settings, answering their cards and approving their requests. Do this only for a phone you carry.'
          ),
          confirmLabel: translateMain('fork.pairing.yourPhone.confirm', 'Mark as mine')
        })
        if (answer !== 'allowed') {
          return { marked: false, reason: answer === 'cancelled' ? 'declined' : 'not-the-window' }
        }
      }
      markYourPhone(phone.deviceId, args.yours)
      return { marked: true }
    }
  )
}
