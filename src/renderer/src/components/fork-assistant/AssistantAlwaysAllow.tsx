// Plan 5.3 (A33): per kind, the assistant may do it without asking. Set only here, in the window.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import type { AlwaysAllowSettings } from '../../../../shared/fork-assistant/assistant-asks'

type Kind = keyof AlwaysAllowSettings

function useKinds(): { kind: Kind; label: string; only: string | null }[] {
  const t = useTranslate()
  return [
    {
      kind: 'send-outside',
      label: t('fork.assistant.always.send', 'Send email, invites, posts and replies as you'),
      only: t('fork.assistant.always.sendOnly', 'Only to (emails, comma-separated)')
    },
    {
      kind: 'shared-work',
      label: t('fork.assistant.always.shared', 'Change shared work (merges, issue states)'),
      only: null
    },
    { kind: 'delete', label: t('fork.assistant.always.delete', 'Delete things'), only: null },
    {
      kind: 'change-bot',
      label: t('fork.assistant.always.bots', 'Change other bots and give them skills'),
      only: t('fork.assistant.always.botsOnly', 'Only these bots (names, comma-separated)')
    },
    {
      kind: 'schedule',
      label: t('fork.assistant.always.schedule', 'Schedules that run other bots'),
      only: null
    }
  ]
}

export function AssistantAlwaysAllow(): React.JSX.Element {
  const t = useTranslate()
  const kinds = useKinds()
  const [settings, setSettings] = useState<AlwaysAllowSettings>({})
  useEffect(() => {
    // The web client's fallback API answers undefined, not the settings.
    void window.api.forkBots?.readAlwaysAllow().then((value) => setSettings(value ?? {}))
  }, [])
  const save = (next: AlwaysAllowSettings): void => {
    setSettings(next)
    void window.api.forkBots?.writeAlwaysAllow(next)
  }
  return (
    <section className="flex flex-col gap-2 px-1">
      <h3 className="text-xs font-semibold text-muted-foreground/80">
        {t('fork.assistant.always.title', 'Always allow')}
      </h3>
      <p className="text-muted-foreground text-xs">
        {t(
          'fork.assistant.always.note',
          'It does these without asking and lists them under What it did. Never for anything that began with someone else.'
        )}
      </p>
      {kinds.map(({ kind, label, only }) => {
        const entry = settings[kind]
        return (
          <div key={kind} className="flex flex-col gap-1">
            <label className="flex items-center justify-between gap-2 text-xs">
              <span>{label}</span>
              <Switch
                checked={entry?.on === true}
                onCheckedChange={(on) =>
                  save({ ...settings, [kind]: { on, only: entry?.only ?? [] } })
                }
              />
            </label>
            {only && entry?.on ? (
              <Input
                placeholder={only}
                defaultValue={entry.only.join(', ')}
                onBlur={(event) =>
                  save({
                    ...settings,
                    [kind]: {
                      on: true,
                      only: event.currentTarget.value
                        .split(',')
                        .map((part) => part.trim())
                        .filter(Boolean)
                    }
                  })
                }
              />
            ) : null}
          </div>
        )
      })}
    </section>
  )
}
