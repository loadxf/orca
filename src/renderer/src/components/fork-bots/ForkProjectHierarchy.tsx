// Project Settings › Bots › Hierarchy (plan 8.1): the project's leader and whom each assigned bot
// reports to, over its default line, shown as a tree under the owner. Only the owner changes it.
import { useTranslate } from '@/i18n/use-translate'
import { useHostBots } from '@/lib/bot-catalog'
import { BotAvatar } from '../bots/BotAvatar'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { Bot } from '../../../../shared/bot-types'
import { effectiveHierarchy } from '../../../../shared/fork-bots/fork-hierarchy'
import type { ForkBotsSettings } from '../../../../shared/fork-bots/fork-bots-settings-types'
import { ForkBotChoiceSelect } from './ForkBotChoiceSelect'
import { ForkHierarchyTree } from './ForkHierarchyTree'
import { writeForkBotsSetting } from './use-fork-bots-settings'

const NONE = '__none__'
const DEFAULT = '__default__'

export function ForkProjectHierarchy({
  projectId,
  settings
}: {
  projectId: string
  settings: ForkBotsSettings
}): React.JSX.Element | null {
  const t = useTranslate()
  const allBots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  const project = settings.projects[projectId]
  const botIds = project?.botIds ?? []
  const bots = botIds.flatMap((id) => allBots.filter((bot) => bot.id === id))
  if (!project || bots.length === 0) {
    return null
  }
  const nameOf = (botId: string): string => allBots.find((bot) => bot.id === botId)?.name ?? botId
  const hierarchy = effectiveHierarchy({
    botIds,
    leaderBotId: project.leaderBotId,
    overrides: project.reportsTo,
    defaults: settings.botReportsTo
  })
  const noOne = t('fork.bots.hierarchy.noOne', 'No one (you)')
  const setLeader = (value: string): void =>
    void writeForkBotsSetting('bots.fork.setProjectLeader', {
      projectId,
      botId: value === NONE ? null : value
    })
  const setReportsTo = (botId: string, value: string): void =>
    void writeForkBotsSetting('bots.fork.setProjectReportsTo', {
      projectId,
      botId,
      reportsTo: value === DEFAULT ? 'default' : value === NONE ? 'none' : { botId: value }
    })
  const reportsToRow = (bot: Bot): React.JSX.Element => {
    // A default naming a bot not on this project leaves this bot reporting to no one here.
    const fallback = botIds.find((id) => id === settings.botReportsTo[bot.id])
    const override = project.reportsTo[bot.id]
    const value = override === undefined ? DEFAULT : override === null ? NONE : override
    const label = t('fork.bots.hierarchy.reportsToOf', '{{bot}} reports to', { bot: bot.name })
    return (
      <li key={bot.id} className="flex min-h-8 items-center gap-2.5 text-sm">
        <BotAvatar bot={bot} className="size-5 rounded-[5px] text-3xs" />
        <span className="min-w-0 flex-1 truncate">{bot.name}</span>
        <ForkBotChoiceSelect
          value={value}
          ariaLabel={label}
          onChange={(next) => setReportsTo(bot.id, next)}
          choices={[
            {
              value: DEFAULT,
              label: t('fork.bots.hierarchy.default', 'Default: {{bot}}', {
                bot: fallback ? nameOf(fallback) : noOne
              })
            },
            { value: NONE, label: noOne },
            ...bots
              .filter((other) => other.id !== bot.id)
              .map((other) => ({ value: other.id, label: other.name }))
          ]}
        />
      </li>
    )
  }
  return (
    <div data-settings-row="" className="space-y-3 py-3">
      <div className="space-y-1">
        <div className="text-sm font-medium">{t('fork.bots.hierarchy.title', 'Hierarchy')}</div>
        <p className="text-xs text-muted-foreground">
          {t(
            'fork.bots.hierarchy.description',
            'Bots hand work down to the bots that report to them and report up to the bot they report to. A line set here replaces the bot’s default for this project.'
          )}
        </p>
      </div>
      <div className="flex min-h-8 items-center gap-2.5 text-sm">
        <span className="min-w-0 flex-1">{t('fork.bots.hierarchy.leader', 'Leader')}</span>
        <ForkBotChoiceSelect
          value={hierarchy.leaderBotId ?? NONE}
          ariaLabel={t('fork.bots.hierarchy.leader', 'Leader')}
          onChange={setLeader}
          choices={[
            { value: NONE, label: t('fork.bots.hierarchy.noLeader', 'No leader') },
            ...bots.map((bot) => ({ value: bot.id, label: bot.name }))
          ]}
        />
      </div>
      <ul className="space-y-0.5">
        {bots.filter((bot) => bot.id !== hierarchy.leaderBotId).map(reportsToRow)}
      </ul>
      <ForkHierarchyTree hierarchy={hierarchy} bots={bots} />
    </div>
  )
}
