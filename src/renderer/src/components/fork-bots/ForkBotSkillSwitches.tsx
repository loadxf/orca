// A bot's settings › Skills from linked projects (plan 5.3): a switch per skill, where Orca links whole
// projects. Owner-only; the bot's own skills live in its folder, which it edits itself, so have none.
import { useTranslate } from '@/i18n/use-translate'
import { Switch } from '../ui/switch'
import { SettingsInsetGroup, SettingsInsetRow } from '../bots/settings-view/BotSettingsRows'
import { useBotSkillProjects } from '../settings/bots/use-bot-skill-projects'
import type { Bot } from '../../../../shared/bot-types'
import type { ForkBotsSettings } from '../../../../shared/fork-bots/fork-bots-settings-types'
import { writeForkBotsSetting } from './use-fork-bots-settings'

export function ForkBotSkillSwitches({
  bot,
  settings
}: {
  bot: Bot
  settings: ForkBotsSettings
}): React.JSX.Element | null {
  const t = useTranslate()
  const linked = bot.skillProjects ?? []
  const views = useBotSkillProjects(bot, linked, linked.length > 0)
  const off = settings.botSkillsOff[bot.id] ?? []
  const rows = linked.flatMap((repoId) => {
    const view = views?.get(repoId)
    return view?.status === 'local'
      ? view.skills.map((skill) => ({ repoId, project: view.name, ...skill }))
      : []
  })
  if (rows.length === 0) {
    return null
  }
  return (
    <SettingsInsetGroup
      title={t('fork.bots.skillSwitches.title', 'Skills from linked projects')}
      foot={t(
        'fork.bots.skillSwitches.foot',
        'Its chats load only the skills switched on. Only you can change these; a bot cannot. {{bot}}’s own skills are in its folder, which it edits itself, so they have no switch.',
        { bot: bot.name }
      )}
    >
      {rows.map((row) => {
        const on = !off.some((entry) => entry.repoId === row.repoId && entry.skill === row.name)
        return (
          <SettingsInsetRow
            key={`${row.repoId}/${row.name}`}
            title={row.name}
            detail={row.project}
            end={
              <Switch
                size="compact"
                className="after:absolute after:-inset-2"
                checked={on}
                aria-label={row.name}
                onCheckedChange={(next) =>
                  void writeForkBotsSetting('bots.fork.setBotSkill', {
                    botId: bot.id,
                    repoId: row.repoId,
                    skill: row.name,
                    on: next
                  })
                }
              />
            }
          />
        )
      })}
    </SettingsInsetGroup>
  )
}
