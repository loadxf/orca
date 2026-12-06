// A bot's Settings › Projects, Memory sharing and Agents it starts, as the desktop's ForkBotProjectsGroup
// and ForkBotAgentSettings: groups after Access, each row opening its page. Only the computer's own bots.
import type { ReactNode } from 'react'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { DrillRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { hostReadClient } from '../../query/host-read-client'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { useHostBotsEntry } from '../host-bot-store'
import { hostBotsKey, pairedHostIdOfBotsKey } from '../host-bots-read'
import type { SheetBot } from '../bot-sheet-operations'
import type { PhoneSkillScan } from '../skills/bot-skills-operations'
import type { SettingsFeature, SettingsRootPage } from '../MobileBotSettingsRoot'
import { forkClaudePluginsRead, type PhoneClaudePlugin } from './fork-bot-settings-operations'
import { MAX_BOT_AGENT_RULES_LENGTH } from '../../../../src/shared/fork-bots/fork-bots-settings-types'
import { MobileForkSavedTextPage } from './MobileForkSavedTextPage'
import {
  memorySharingModeLabel,
  MobileForkBotMemorySharingPage,
  savedMemorySharing
} from './MobileForkBotMemorySharingPage'
import {
  MobileForkBotPluginsPage,
  MobileForkBotSkillsPage,
  type ForkLinkedSkill
} from './MobileForkBotSwitchPages'
import {
  assignedProjectCount,
  botReportsToLabel,
  MobileForkBotProjectsPage,
  MobileForkBotReportsToPage
} from './MobileForkBotProjectsPages'
import { useForkBotSettings } from './use-fork-bot-settings'
import { useForkLocalProjects } from './use-fork-local-projects'
import { useSettingsHostRead } from '../../settings/use-settings-host-read'

async function readClaudePlugins(client: RpcClient): Promise<readonly PhoneClaudePlugin[]> {
  const reply = await forkClaudePluginsRead.request(hostReadClient(client))
  return forkClaudePluginsRead.interpret(reply).plugins
}

function linkedSkills(scan: PhoneSkillScan | null): ForkLinkedSkill[] {
  return (scan?.projects ?? []).flatMap((project) =>
    project.status === 'local'
      ? project.skills.map((skill) => ({
          repoId: project.repoId,
          project: project.name,
          name: skill.name
        }))
      : []
  )
}

export function useForkBotAgentSettings(
  settings: {
    client: RpcClient | null
    routeBot: { bot: SheetBot; reads: number; hostKey: string }
    showToast: (message: string, durationMs?: number) => void
  },
  options: {
    banner: ReactNode
    locked: boolean
    page: SettingsRootPage | null
    setPage: (page: SettingsRootPage | null) => void
    scan: PhoneSkillScan | null
  }
): SettingsFeature {
  const t = useMobileTranslation()
  const { client, routeBot } = settings
  const { bot, hostKey } = routeBot
  const local =
    hostBotsKey(pairedHostIdOfBotsKey(hostKey) ?? '', LOCAL_EXECUTION_HOST_ID) === hostKey
  const fork = useForkBotSettings(client, local, routeBot.reads, settings.showToast)
  const hostBots = useHostBotsEntry(local ? hostKey : null)?.bots
  const projectsRead = useForkLocalProjects(local ? client : null, routeBot.reads)
  const projects = projectsRead.value
  const claude = bot.agent === 'claude'
  const pluginsRead = useSettingsHostRead(
    local && claude ? client : null,
    readClaudePlugins,
    routeBot.reads
  )
  const plugins = pluginsRead.value
  const forkSettings = fork.settings
  if (!local || !forkSettings) {
    return { rows: [], page: null }
  }
  const skills = linkedSkills(options.scan)
  const skillsOff = forkSettings.botSkillsOff[bot.id] ?? []
  const rules = forkSettings.botAgentRules[bot.id] ?? ''
  const pluginChoices = forkSettings.botClaudePlugins[bot.id] ?? {}
  const onOfAll = (on: number, all: number) =>
    t('bots.forkSettings.onOfAll', '{{on}} of {{all}} on', { on, all })
  const back = {
    label: t('bots.lookAround.back', 'Back to Settings'),
    onPress: () => options.setPage(null)
  }
  const shared = {
    bot,
    settings: forkSettings,
    disabled: options.locked || fork.busy,
    banner: options.banner,
    write: fork.write,
    onBack: back
  }
  const pluginRow = claude || bot.agent === 'codex'
  const computerBots = hostBots ?? [bot]
  const rows: SettingsFeature['rows'] = [
    ...(projects && projects.length > 0
      ? [
          {
            key: 'reports-to',
            group: 'projects' as const,
            node: (
              <DrillRow
                label={t('bots.forkSettings.reportsTo', 'Reports to')}
                value={botReportsToLabel(t, forkSettings, bot.id, computerBots)}
                onPress={() => options.setPage('reports-to')}
              />
            )
          },
          {
            key: 'projects',
            group: 'projects' as const,
            node: (
              <DrillRow
                label={t('bots.forkSettings.projects', 'Projects')}
                value={t('bots.forkSettings.assigned', '{{count}} assigned', {
                  count: assignedProjectCount(forkSettings, bot.id),
                  defaultValue_one: '{{count}} assigned'
                })}
                onPress={() => options.setPage('projects')}
              />
            )
          }
        ]
      : []),
    {
      key: 'memory-sharing',
      group: 'memory-sharing',
      node: (
        <DrillRow
          label={t('bots.forkSettings.shareWith', 'Share memory with')}
          value={memorySharingModeLabel(t, savedMemorySharing(forkSettings, bot.id).mode)}
          onPress={() => options.setPage('memory-sharing')}
        />
      )
    },
    {
      key: 'agent-rules',
      group: 'agents',
      node: (
        <DrillRow
          label={t('bots.forkSettings.rules', 'Agent rules')}
          value={rules.trim() ? rules.trim() : t('bots.settings.none', 'None')}
          detail={rules.trim() !== ''}
          onPress={() => options.setPage('agent-rules')}
        />
      )
    },
    ...(skills.length > 0
      ? [
          {
            key: 'linked-skills',
            group: 'agents' as const,
            node: (
              <DrillRow
                label={t('bots.forkSettings.linkedSkills', 'Skills from linked projects')}
                value={onOfAll(
                  skills.filter(
                    (skill) =>
                      !skillsOff.some(
                        (entry) => entry.repoId === skill.repoId && entry.skill === skill.name
                      )
                  ).length,
                  skills.length
                )}
                onPress={() => options.setPage('linked-skills')}
              />
            )
          }
        ]
      : []),
    ...(pluginRow
      ? [
          {
            key: 'plugins',
            group: 'agents' as const,
            node: (
              <DrillRow
                label={t('bots.forkSettings.plugins', 'Plugins')}
                value={
                  claude
                    ? plugins && plugins.length > 0
                      ? onOfAll(
                          plugins.filter((plugin) => pluginChoices[plugin.id] ?? plugin.enabled)
                            .length,
                          plugins.length
                        )
                      : ''
                    : forkSettings.botCodexPluginsOff.includes(bot.id)
                      ? t('bots.forkSettings.off', 'Off')
                      : t('bots.forkSettings.on', 'On')
                }
                onPress={() => options.setPage('plugins')}
              />
            )
          }
        ]
      : [])
  ]
  const page =
    options.page === 'reports-to' ? (
      <MobileForkBotReportsToPage {...shared} bots={computerBots} />
    ) : options.page === 'projects' ? (
      <MobileForkBotProjectsPage {...shared} bots={computerBots} projects={projectsRead} />
    ) : options.page === 'memory-sharing' ? (
      <MobileForkBotMemorySharingPage
        bot={bot}
        bots={computerBots}
        projects={projects ?? []}
        settings={forkSettings}
        locked={options.locked}
        busy={fork.busy}
        banner={options.banner}
        write={fork.write}
        onBack={back}
      />
    ) : options.page === 'agent-rules' ? (
      <MobileForkSavedTextPage
        title={t('bots.forkSettings.rules', 'Agent rules')}
        placeholder={t(
          'bots.forkSettings.rulesPlaceholder',
          'For example: run the tests before you report back.'
        )}
        detail={t(
          'bots.forkSettings.rulesDetail',
          'Every agent {{bot}} starts is given these with each message. Agents in a terminal get them once, when they start.',
          { bot: bot.name }
        )}
        maxLength={MAX_BOT_AGENT_RULES_LENGTH}
        saved={rules}
        save={(text) =>
          fork.write({ method: 'bots.fork.setBotAgentRules', params: { botId: bot.id, text } })
        }
        locked={options.locked}
        busy={fork.busy}
        banner={options.banner}
        onBack={back.onPress}
      />
    ) : options.page === 'linked-skills' ? (
      <MobileForkBotSkillsPage {...shared} skills={skills} />
    ) : options.page === 'plugins' && pluginRow ? (
      <MobileForkBotPluginsPage {...shared} agent={bot.agent} plugins={pluginsRead} />
    ) : null
  return { rows, page }
}
