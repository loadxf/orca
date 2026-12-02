// A bot's settings › Projects (plan 5.3, 8.1): whom it reports to by default, and the projects it is
// assigned to, the same lists each project's Bots section edits, with its place on each. Only this
// computer's bots have projects for now (decision 29).
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { useHostBots } from '@/lib/bot-catalog'
import { Switch } from '../ui/switch'
import { SettingsInsetGroup, SettingsInsetRow } from '../bots/settings-view/BotSettingsRows'
import type { Bot } from '../../../../shared/bot-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import {
  MAX_PROJECT_BOTS,
  type ForkBotsSettings
} from '../../../../shared/fork-bots/fork-bots-settings-types'
import { effectiveHierarchy } from '../../../../shared/fork-bots/fork-hierarchy'
import {
  effectiveProjectComputer,
  projectComputerRunsBots
} from '../../../../shared/fork-bots/fork-project-computer'
import { useLocalProjects } from './use-bot-chat-projects'
import { useForkBotsSettings, writeForkBotsSetting } from './use-fork-bots-settings'
import { useForkComputers } from './use-fork-computers'
import { ForkBotChoiceSelect } from './ForkBotChoiceSelect'

const NO_ONE = '__none__'

/** Where the bot sits on an assigned project: it leads, or the bot it reports to there. */
function useProjectPlace(bot: Bot, settings: ForkBotsSettings | null) {
  const t = useTranslate()
  const bots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  return (projectId: string): string | undefined => {
    const project = settings?.projects[projectId]
    if (!settings || !project?.botIds.includes(bot.id)) {
      return undefined
    }
    const hierarchy = effectiveHierarchy({
      botIds: project.botIds,
      leaderBotId: project.leaderBotId,
      overrides: project.reportsTo,
      defaults: settings.botReportsTo
    })
    if (hierarchy.leaderBotId === bot.id) {
      return t('fork.bots.botProjects.leads', 'Leads this project')
    }
    const to = hierarchy.reportsTo[bot.id]
    const name = to ? bots.find((entry) => entry.id === to)?.name : undefined
    return name
      ? t('fork.bots.botProjects.reportsTo', 'Reports to {{bot}}', { bot: name })
      : t('fork.bots.botProjects.reportsToYou', 'Reports to you')
  }
}

function ForkBotReportsToRow({
  bot,
  settings
}: {
  bot: Bot
  settings: ForkBotsSettings
}): React.JSX.Element {
  const t = useTranslate()
  const others = useHostBots(LOCAL_EXECUTION_HOST_ID).filter((other) => other.id !== bot.id)
  const title = t('fork.bots.botProjects.defaultReportsTo', 'Reports to')
  return (
    <SettingsInsetRow
      title={title}
      detail={t('fork.bots.botProjects.defaultReportsToDetail', 'Unless a project sets another')}
      end={
        <ForkBotChoiceSelect
          value={settings.botReportsTo[bot.id] ?? NO_ONE}
          ariaLabel={title}
          onChange={(next) =>
            void writeForkBotsSetting('bots.fork.setBotReportsTo', {
              botId: bot.id,
              reportsTo: next === NO_ONE ? null : next
            })
          }
          choices={[
            { value: NO_ONE, label: t('fork.bots.hierarchy.noOne', 'No one (you)') },
            ...others.map((other) => ({ value: other.id, label: other.name }))
          ]}
        />
      }
    />
  )
}

export function ForkBotProjectsGroup({ bot }: { bot: Bot }): React.JSX.Element | null {
  const t = useTranslate()
  const settings = useForkBotsSettings()
  const projects = useLocalProjects()
  const setups = useAppStore((s) => s.projectHostSetups)
  const computers = useForkComputers()
  const placeOn = useProjectPlace(bot, settings)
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
      <ForkBotReportsToRow bot={bot} settings={settings} />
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
            : placeOn(project.id)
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
