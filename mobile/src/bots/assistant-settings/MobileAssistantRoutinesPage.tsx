// Routines, as the window's: follow-ups on weekdays, and the routines Orca gathers your calendar and
// mail for, each on or off at an hour.
import { useState } from 'react'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { DrillRow, SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsSection } from '../../settings/settings-screen-frame'
import {
  GATHER_ROUTINES,
  ROUTINE_DEFAULT_HOURS,
  routineLabel,
  type GatherRoutine
} from './assistant-settings-copy'
import { MobileAssistantNumberPage } from './MobileAssistantNumberPage'
import type { AssistantSettingsPageProps } from './use-mobile-assistant-settings'

type RoutineValue = { on: boolean; hour?: number }

export function MobileAssistantRoutinesPage(props: AssistantSettingsPageProps) {
  const t = useMobileTranslation()
  const [editingHour, setEditingHour] = useState<GatherRoutine | null>(null)
  const { routines, followUps } = props.settings
  const write = (routine: GatherRoutine, value: RoutineValue) => {
    // Only the routines and fields the computer takes; it refuses anything else.
    const next: Partial<Record<GatherRoutine, RoutineValue>> = {}
    for (const each of GATHER_ROUTINES) {
      const held = each === routine ? value : routines[each]
      if (held) {
        next[each] = { on: held.on, ...(held.hour === undefined ? {} : { hour: held.hour }) }
      }
    }
    return props.save({ method: 'bots.fork.setAssistantRoutines', params: { routines: next } })
  }
  const hourOf = (routine: GatherRoutine) =>
    routines[routine]?.hour ?? ROUTINE_DEFAULT_HOURS[routine]

  if (editingHour) {
    return (
      <MobileAssistantNumberPage
        title={t('fork.assistant.settings.routineHour', '{{routine}} at (hour, 0–23)', {
          routine: routineLabel(t, editingHour)
        })}
        detail={t(
          'fork.assistant.settings.routineHourDetail',
          'It runs once a day, at or after this hour.'
        )}
        saved={hourOf(editingHour)}
        min={0}
        max={23}
        locked={props.locked}
        banner={props.banner}
        save={(hour) => write(editingHour, { on: true, hour })}
        onBack={() => setEditingHour(null)}
      />
    )
  }
  return (
    <>
      <SheetHeader title={t('fork.assistant.routines.title', 'Routines')} onBack={props.onBack} />
      {props.banner}
      <SettingsSection first>
        <SwitchRow
          label={t(
            'fork.assistant.routines.followUps',
            'Follow-ups, weekdays at 10: it has tools and nudges bots'
          )}
          value={followUps}
          disabled={props.locked}
          onChange={(on) =>
            void props.save({ method: 'bots.fork.setAssistantFollowUps', params: { on } })
          }
        />
      </SettingsSection>
      <SettingsSection
        footer={t(
          'fork.assistant.routines.note',
          'Orca reads your calendar and mail for these and the assistant writes them with no tools.'
        )}
      >
        {GATHER_ROUTINES.flatMap((routine) => {
          const entry = routines[routine]
          const on = entry?.on === true
          return [
            <SwitchRow
              key={routine}
              label={routineLabel(t, routine)}
              value={on}
              disabled={props.locked}
              onChange={(next) =>
                void write(routine, {
                  on: next,
                  ...(entry?.hour === undefined ? {} : { hour: entry.hour })
                })
              }
            />,
            // Meeting prep runs before each meeting, so it has no hour.
            ...(on && routine !== 'prep'
              ? [
                  <DrillRow
                    key={`${routine}-hour`}
                    label={t('fork.assistant.settings.at', 'At')}
                    value={`${hourOf(routine)}:00`}
                    disabled={props.locked}
                    onPress={() => setEditingHour(routine)}
                  />
                ]
              : [])
          ]
        })}
      </SettingsSection>
    </>
  )
}
