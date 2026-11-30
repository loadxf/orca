// Project Settings › Bots › Memory (plan 6.2): a shortcut that writes each assigned bot's own memory
// sharing so the project's bots share with each other. One place holds the truth: each bot's page
// shows the result. The row says what the switch will do before it is used.
import { useTranslate } from '@/i18n/use-translate'
import { useHostBots } from '@/lib/bot-catalog'
import { Switch } from '../ui/switch'
import { SettingsRow } from '../settings/form-controls/SettingsFormControls'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { ForkBotsSettings } from '../../../../shared/fork-bots/fork-bots-settings-types'
import {
  DEFAULT_MEMORY_SHARING,
  type ForkMemorySharing
} from '../../../../shared/fork-bots/fork-memory-sharing-types'
import {
  planProjectMemoryShortcut,
  projectSharesMemory
} from '../../../../shared/fork-bots/fork-memory-sharing-plan'
import { writeForkBotsSetting } from './use-fork-bots-settings'

export function ForkProjectMemoryShortcut({
  projectId,
  settings
}: {
  projectId: string
  settings: ForkBotsSettings
}): React.JSX.Element | null {
  const t = useTranslate()
  const bots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  const botIds = settings.projects[projectId]?.botIds ?? []
  if (botIds.length < 2) {
    return null
  }
  const current = (botId: string): ForkMemorySharing =>
    settings.botMemorySharing[botId] ?? DEFAULT_MEMORY_SHARING
  const nameOf = (botId: string): string => bots.find((entry) => entry.id === botId)?.name ?? botId
  const on = projectSharesMemory({ projectId, botIds, current })
  const { plan, closed } = planProjectMemoryShortcut({ projectId, botIds, current, on: !on })
  const names = (ids: Iterable<string>): string => [...ids].map(nameOf).join(', ')
  const lines = [
    plan.size > 0
      ? on
        ? t(
            'fork.bots.projectMemory.willDrop',
            'Turning this off takes the project out of the chosen projects of: {{bots}}.',
            { bots: names(plan.keys()) }
          )
        : t(
            'fork.bots.projectMemory.willAdd',
            'Turning this on sets these bots to share with the project’s bots: {{bots}}.',
            { bots: names(plan.keys()) }
          )
      : on
        ? t(
            'fork.bots.projectMemory.nothingToDrop',
            'Its bots share with all bots or with the bots on their projects; change that on each bot’s page.'
          )
        : null,
    closed.length > 0
      ? t(
          'fork.bots.projectMemory.closed',
          'Set to No bots, so left as they are: {{bots}}. Open one on its own page.',
          { bots: names(closed) }
        )
      : null
  ].filter((line): line is string => line !== null)
  const label = t('fork.bots.projectMemory.label', 'Share memory among its bots')
  return (
    <SettingsRow
      label={label}
      description={[
        t(
          'fork.bots.projectMemory.description',
          'Writes each assigned bot’s own memory sharing; each bot’s page shows the result.'
        ),
        ...lines
      ].join(' ')}
      control={
        <Switch
          checked={on}
          disabled={plan.size === 0}
          aria-label={label}
          onCheckedChange={(next) =>
            void writeForkBotsSetting('bots.fork.setProjectMemorySharing', { projectId, on: next })
          }
        />
      }
    />
  )
}
