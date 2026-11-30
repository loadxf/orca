// A bot's settings › Projects (plan 5.3): the projects it is assigned to, the same lists each
// project's Bots section edits. Only this computer's bots have projects for now (decision 29).
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { Switch } from '../ui/switch'
import { SettingsInsetGroup, SettingsInsetRow } from '../bots/settings-view/BotSettingsRows'
import type { Bot } from '../../../../shared/bot-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { MAX_PROJECT_BOTS } from '../../../../shared/fork-bots/fork-bots-settings-types'
import {
  effectiveProjectComputer,
  projectComputerRunsBots
} from '../../../../shared/fork-bots/fork-project-computer'
import { useLocalProjects } from './use-bot-chat-projects'
import { useForkBotsSettings, writeForkBotsSetting } from './use-fork-bots-settings'
import { useForkComputers } from './use-fork-computers'

export function ForkBotProjectsGroup({ bot }: { bot: Bot }): React.JSX.Element | null {
  const t = useTranslate()
  const settings = useForkBotsSettings()
  const projects = useLocalProjects()
  const setups = useAppStore((s) => s.projectHostSetups)
  const computers = useForkComputers()
  if (bot.hostId !== LOCAL_EXECUTION_HOST_ID || !settings || projects.length === 0) {
    return null
  }
  const computerOf = (projectId: string): ExecutionHostId | null =>
    effectiveProjectComputer({
      chosen: settings.projects[projectId]?.computer ?? null,
      defaultComputer: settings.defaultComputer,
      setupHostIds: [
        ...new Set(setups.filter((s) => s.projectId === projectId).map((s) => s.hostId))
      ]
    })
  return (
    <SettingsInsetGroup
      title={t('fork.bots.botProjects.title', 'Projects')}
      foot={t(
        'fork.bots.botProjects.foot',
        'The same as each project’s assigned bots. Only you can change these; a bot cannot.'
      )}
    >
      {projects.map((project) => {
        const botIds = settings.projects[project.id]?.botIds ?? []
        const on = botIds.includes(bot.id)
        const computer = computerOf(project.id)
        const here = projectComputerRunsBots(computer)
        const full = !on && botIds.length >= MAX_PROJECT_BOTS
        const detail = !here
          ? t('fork.bots.botProjects.notHere', 'On {{computer}}: not available for bots yet', {
              computer: computer ? computers.labelOf(computer) : ''
            })
          : full
            ? t('fork.bots.botProjects.full', 'Has {{max}} bots, the most a project holds', {
                max: MAX_PROJECT_BOTS
              })
            : undefined
        return (
          <SettingsInsetRow
            key={project.id}
            title={project.displayName}
            detail={detail}
            muted={!here}
            end={
              <Switch
                size="compact"
                className="after:absolute after:-inset-2"
                checked={on}
                disabled={!here || full}
                aria-label={project.displayName}
                onCheckedChange={(assigned) =>
                  void writeForkBotsSetting('bots.fork.setBotProject', {
                    botId: bot.id,
                    projectId: project.id,
                    assigned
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
