// Plan 7.2 (A47): the routines Orca gathers for, each on or off at an hour.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { ROUTINE_DEFAULT_HOURS, typedHour } from '../../../../shared/fork-assistant/assistant-asks'

type Settings = Record<string, { on: boolean; hour?: number }>

export function AssistantRoutines(): React.JSX.Element {
  const t = useTranslate()
  const [settings, setSettings] = useState<Settings>({})
  const [followUps, setFollowUps] = useState(false)
  useEffect(() => {
    // The web client's fallback API answers undefined, not the settings.
    void window.api.forkBots?.readRoutines().then((value) => setSettings(value ?? {}))
    void window.api.forkBots?.followUpsOn().then((on) => setFollowUps(on === true))
  }, [])
  const save = (next: Settings): void => {
    setSettings(next)
    void window.api.forkBots?.writeRoutines(next)
  }
  const routines = [
    { key: 'brief', label: t('fork.assistant.routines.brief', 'Morning brief'), hour: true },
    {
      key: 'summary',
      label: t('fork.assistant.routines.summary', 'End-of-day summary'),
      hour: true
    },
    { key: 'triage', label: t('fork.assistant.routines.triage', 'Inbox triage'), hour: true },
    {
      key: 'prep',
      label: t('fork.assistant.routines.prep', 'Meeting prep, 15 minutes before'),
      hour: false
    }
  ]
  return (
    <section className="flex flex-col gap-2 px-1">
      <h3 className="text-xs font-semibold text-muted-foreground/80">
        {t('fork.assistant.routines.title', 'Routines')}
      </h3>
      <p className="text-muted-foreground text-xs">
        {t(
          'fork.assistant.routines.note',
          'Orca reads your calendar and mail for these and the assistant writes them with no tools.'
        )}
      </p>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex-1">
          {t(
            'fork.assistant.routines.followUps',
            'Follow-ups, weekdays at 10: it has tools and nudges bots'
          )}
        </span>
        <Switch
          checked={followUps}
          onCheckedChange={(on) => {
            setFollowUps(on)
            void window.api.forkBots?.setFollowUps(on)
          }}
        />
      </div>
      {routines.map(({ key, label, hour }) => {
        const entry = settings[key]
        const shownHour = entry?.hour ?? ROUTINE_DEFAULT_HOURS[key]
        return (
          <div key={key} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex-1">{label}</span>
            {hour && entry?.on ? (
              <Input
                // Remounted with the saved hour, so a value that isn't saved doesn't stay shown.
                key={`${key}:${shownHour}`}
                className="w-16"
                type="number"
                min={0}
                max={23}
                defaultValue={shownHour}
                onBlur={(event) => {
                  const hour = typedHour(event.currentTarget.value)
                  if (hour === null) {
                    event.currentTarget.value = String(shownHour)
                    return
                  }
                  save({ ...settings, [key]: { on: true, hour } })
                }}
              />
            ) : null}
            <Switch
              checked={entry?.on === true}
              onCheckedChange={(on) =>
                save({
                  ...settings,
                  [key]: { on, ...(entry?.hour === undefined ? {} : { hour: entry.hour }) }
                })
              }
            />
          </div>
        )
      })}
    </section>
  )
}
