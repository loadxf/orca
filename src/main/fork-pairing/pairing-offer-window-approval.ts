// Decision 40: a pairing link asked for outside the Orca window (`orca pair`, an add-on, any program
// with a shell here) is made only after a click in the window. Whoever holds the link can use this
// Orca as its owner. A native dialog, so nothing running in the window's page can answer it.
import type { BrowserWindow } from 'electron'
import { translateMain } from '../i18n/main-i18n'
import { confirmPluginAction } from '../plugins/consent/plugin-action-confirmation'
import type { PairingCreateOfferParams } from '../../shared/remote-runtime/pairing/pairing-create-offer-contract'
import type { PairingOfferApproval } from './pairing-offer-approval'

function question(params: PairingCreateOfferParams): { message: string; detail: string } {
  const message =
    params.scope === 'mobile'
      ? translateMain(
          'fork.pairing.windowApproval.mobileMessage',
          'A program on this computer asked for a link to pair a phone with Orca.'
        )
      : translateMain(
          'fork.pairing.windowApproval.runtimeMessage',
          'A program on this computer asked for a link to connect another Orca to this one.'
        )
  const lines = [
    translateMain(
      'fork.pairing.windowApproval.detail',
      'Whoever holds the link can use this Orca. Allow it only if you just ran `orca pair` yourself.'
    )
  ]
  if (params.grantDesktopControl) {
    lines.push(
      translateMain(
        'fork.pairing.windowApproval.desktopControl',
        'The link also lets that Orca control this computer’s desktop.'
      )
    )
  }
  return { message, detail: lines.join('\n\n') }
}

export function windowPairingOfferApproval(
  getWindow: () => BrowserWindow | null
): PairingOfferApproval {
  return async (params, signal) => {
    const { answer } = await confirmPluginAction(
      getWindow(),
      {
        ...question(params),
        confirmLabel: translateMain('fork.pairing.windowApproval.allow', 'Make the link')
      },
      signal
    )
    if (answer === 'allowed') {
      return null
    }
    return answer === 'cancelled'
      ? {
          available: false,
          reason: 'pairing_declined_in_window',
          guidance: translateMain(
            'fork.pairing.windowApproval.declined',
            'The link was declined in the Orca window.'
          )
        }
      : {
          available: false,
          reason: 'pairing_needs_window_click',
          guidance: translateMain(
            'fork.pairing.windowApproval.noWindow',
            'A pairing link made outside the Orca window needs a click there. Open the Orca window (not minimized) and run this again, or make the link in Orca’s settings.'
          )
        }
  }
}
