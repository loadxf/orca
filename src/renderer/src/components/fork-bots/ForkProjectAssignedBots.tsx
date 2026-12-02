// Project Settings › Bots: which of this computer's bots work on the project, up to the room's 32.
import { useTranslate } from '@/i18n/use-translate'
import { useHostBots } from '@/lib/bot-catalog'
import { Checkbox } from '../ui/checkbox'
import { BotAvatar } from '../bots/BotAvatar'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { MAX_PROJECT_BOTS } from '../../../../shared/fork-bots/fork-bots-settings-types'
import { writeForkBotsSetting } from './use-fork-bots-settings'

export function ForkProjectAssignedBots({
  projectId,
  assigned
}: {
  projectId: string
  assigned: readonly string[]
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  const full = assigned.length >= MAX_PROJECT_BOTS
  const toggle = (botId: string, on: boolean): void => {
    void writeForkBotsSetting('bots.fork.setProjectBots', {
      projectId,
      botIds: on ? [...assigned, botId] : assigned.filter((id) => id !== botId)
    })
  }
  return (
    <div data-settings-row="" className="space-y-2 py-3">
      <div className="space-y-1">
        <div className="text-sm font-medium">
          {t('fork.bots.projectSettings.assignedBots', 'Assigned bots')}
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            'fork.bots.projectSettings.assignedBotsDescription',
            'The bots that work on this project, up to {{max}}. {{assigned}} assigned.',
            { max: MAX_PROJECT_BOTS, assigned: assigned.length }
          )}
        </p>
      </div>
      {bots.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('fork.bots.projectSettings.noBots', 'This computer has no bots yet.')}
        </p>
      ) : (
        <ul className="space-y-0.5">
          {bots.map((bot) => {
            const on = assigned.includes(bot.id)
            return (
              <li key={bot.id}>
                <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50">
                  <Checkbox
                    checked={on}
                    disabled={!on && full}
                    onCheckedChange={(checked) => toggle(bot.id, checked === true)}
                  />
                  <BotAvatar bot={bot} className="size-5 rounded-[5px] text-3xs" />
                  <span className="min-w-0 truncate">{bot.name}</span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
