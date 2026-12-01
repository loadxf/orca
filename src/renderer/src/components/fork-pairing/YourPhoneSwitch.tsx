import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Label } from '../ui/label'
import { Switch } from '../ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import { refreshPairedMobileDevices } from '../mobile/paired-mobile-devices'

/** Decision 40: only a phone marked here counts as the owner. Marking asks again in a system dialog. */
export function YourPhoneSwitch({
  deviceId,
  yours
}: {
  deviceId: string
  yours: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const switchId = useId()
  const [busy, setBusy] = useState(false)
  const setYours = (next: boolean): void => {
    setBusy(true)
    void window.api.mobile
      .setPhoneYours({ deviceId, yours: next })
      .then((result) => {
        if (!result.marked && result.reason !== 'declined') {
          toast.error(
            t(
              'fork.pairing.yourPhone.failed',
              'Couldn’t mark this phone. Keep the Orca window open and in front, then try again.'
            )
          )
        }
      })
      .finally(() => refreshPairedMobileDevices({ force: true }).finally(() => setBusy(false)))
  }
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <Switch id={switchId} checked={yours} disabled={busy} onCheckedChange={setYours} />
      <Label htmlFor={switchId} variant="settings">
        {yours
          ? t('fork.pairing.yourPhone.on', 'Your phone: it can act as you')
          : t('fork.pairing.yourPhone.off', 'Mark as your phone so it can act as you')}
      </Label>
    </div>
  )
}
