import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Label } from '../ui/label'
import { Switch } from '../ui/switch'
import { useTranslate } from '@/i18n/use-translate'

/** Decision 40: only a phone or computer marked here counts as the owner. Marking asks again in a
 *  system dialog. `onChanged`: reread the list it is on. */
export function YourDeviceSwitch({
  deviceId,
  yours,
  kind,
  onChanged
}: {
  deviceId: string
  yours: boolean
  kind: 'phone' | 'computer'
  onChanged: () => Promise<unknown>
}): React.JSX.Element {
  const t = useTranslate()
  const switchId = useId()
  const [busy, setBusy] = useState(false)
  const setYours = (next: boolean): void => {
    setBusy(true)
    void window.api.mobile
      .setDeviceYours({ deviceId, yours: next })
      .then((result) => {
        if (!result.marked && result.reason !== 'declined') {
          toast.error(
            t(
              'fork.pairing.yourDevice.failed',
              'Couldn’t mark it. Keep the Orca window open and in front, then try again.'
            )
          )
        }
      })
      .finally(() => onChanged().finally(() => setBusy(false)))
  }
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <Switch id={switchId} checked={yours} disabled={busy} onCheckedChange={setYours} />
      <Label htmlFor={switchId} variant="settings">
        {kind === 'phone'
          ? yours
            ? t('fork.pairing.yourDevice.phoneOn', 'Your phone: it can act as you')
            : t('fork.pairing.yourDevice.phoneOff', 'Mark as your phone so it can act as you')
          : yours
            ? t(
                'fork.pairing.yourDevice.computerOn',
                'Your computer: its Orca window can act as you'
              )
            : t(
                'fork.pairing.yourDevice.computerOff',
                'Mark as your computer so its Orca window can act as you'
              )}
      </Label>
    </div>
  )
}
