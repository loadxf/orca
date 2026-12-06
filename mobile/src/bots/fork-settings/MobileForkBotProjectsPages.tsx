// A bot's Settings › Projects, as the desktop's ForkBotProjectsGroup: whom it reports to by default, and
// the projects it is assigned to, with its place on each. Only you change these; a bot cannot.
import type { ReactNode } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import { MAX_PROJECT_BOTS } from '../../../../src/shared/fork-bots/fork-bots-settings-types'
import { effectiveHierarchy } from '../../../../src/shared/fork-bots/fork-hierarchy'
import {
  effectiveProjectComputer,
  projectComputerRunsBots
} from '../../../../src/shared/fork-bots/fork-project-computer'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { CheckRow, SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import type { Translate } from '../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsEmptyRow, SettingsSection } from '../../settings/settings-screen-frame'
import type { PhoneForkBotsSettings } from './fork-bot-settings-operations'
import { SettingsReadPending } from '../../settings/SettingsReadPending'
import type { SettingsHostRead } from '../../settings/use-settings-host-read'
import type { ForkLocalProject } from './use-fork-local-projects'
import type { ForkBotSettingWrite } from './use-fork-bot-settings'

type NamedBot = { id: string; name: string }

type PageProps = {
  bot: NamedBot
  /** Every bot on its computer, this one included. */
  bots: readonly NamedBot[]
  settings: PhoneForkBotsSettings
  disabled: boolean
  banner: ReactNode
  write: ForkBotSettingWrite
  onBack: { label: string; onPress: () => void }
}

/** Whom the bot reports to unless a project sets another; "No one (you)" without a default. */
export function botReportsToLabel(
  t: Translate,
  settings: PhoneForkBotsSettings,
  botId: string,
  bots: readonly NamedBot[]
): string {
  const to = settings.botReportsTo[botId]
  return (
    (to && bots.find((entry) => entry.id === to)?.name) ||
    t('bots.forkSettings.noOne', 'No one (you)')
  )
}

export function MobileForkBotReportsToPage(props: PageProps) {
  const t = useMobileTranslation()
  const current = props.settings.botReportsTo[props.bot.id] ?? null
  const pick = (reportsTo: string | null) =>
    void props
      .write({ method: 'bots.fork.setBotReportsTo', params: { botId: props.bot.id, reportsTo } })
      .then((ok) => ok && props.onBack.onPress())
  const others = props.bots.filter((other) => other.id !== props.bot.id)
  return (
    <>
      <SheetHeader title={t('bots.forkSettings.reportsTo', 'Reports to')} onBack={props.onBack} />
      {props.banner}
      <SettingsSection
        first
        radioGroup
        footer={t('bots.forkSettings.reportsToDetail', 'Unless a project sets another.')}
      >
        <CheckRow
          label={t('bots.forkSettings.noOne', 'No one (you)')}
          radio
          checked={current === null}
          disabled={props.disabled}
          onPress={() => pick(null)}
        />
        {others.map((other) => (
          <CheckRow
            key={other.id}
            label={other.name}
            radio
            checked={current === other.id}
            disabled={props.disabled}
            onPress={() => pick(other.id)}
          />
        ))}
      </SettingsSection>
    </>
  )
}

/** Where the bot sits on an assigned project: it leads, or the bot it reports to there. */
function projectPlace(t: Translate, props: PageProps, projectId: string): string | undefined {
  const project = props.settings.projects[projectId]
  if (!project?.botIds.includes(props.bot.id)) {
    return undefined
  }
  const hierarchy = effectiveHierarchy({
    botIds: project.botIds,
    leaderBotId: project.leaderBotId,
    overrides: project.reportsTo,
    defaults: props.settings.botReportsTo
  })
  if (hierarchy.leaderBotId === props.bot.id) {
    return t('bots.forkSettings.leads', 'Leads this project')
  }
  const to = hierarchy.reportsTo[props.bot.id]
  const name = to ? props.bots.find((entry) => entry.id === to)?.name : undefined
  return name
    ? t('bots.forkSettings.reportsToBot', 'Reports to {{bot}}', { bot: name })
    : t('bots.forkSettings.reportsToYou', 'Reports to you')
}

export function MobileForkBotProjectsPage(
  props: PageProps & { projects: SettingsHostRead<ForkLocalProject[]> }
) {
  const t = useMobileTranslation()
  const { settings } = props
  return (
    <>
      <SheetHeader title={t('bots.forkSettings.projects', 'Projects')} onBack={props.onBack} />
      {props.banner}
      <SettingsSection
        first
        footer={t(
          'bots.forkSettings.projectsFoot',
          'The same as each project’s assigned bots. Only you can change these; a bot cannot.'
        )}
      >
        {props.projects.value === null ? (
          <SettingsReadPending
            read={props.projects}
            loading={t('bots.forkSettings.projectsLoading', 'Reading projects…')}
            failed={t('bots.forkSettings.projectsFailed', 'Couldn’t read the projects.')}
          />
        ) : props.projects.value.length === 0 ? (
          <SettingsEmptyRow>
            {t('bots.forkSettings.noProjects', 'This computer has no projects yet.')}
          </SettingsEmptyRow>
        ) : (
          props.projects.value.map((project) => {
            const botIds = settings.projects[project.id]?.botIds ?? []
            const on = botIds.includes(props.bot.id)
            const computer = effectiveProjectComputer({
              chosen: parseExecutionHostId(settings.projects[project.id]?.computer)?.id ?? null,
              defaultComputer:
                parseExecutionHostId(settings.defaultComputer)?.id ?? LOCAL_EXECUTION_HOST_ID,
              setupHostIds: project.setupHostIds
            })
            const here = projectComputerRunsBots(computer)
            const full = !on && botIds.length >= MAX_PROJECT_BOTS
            return (
              <SwitchRow
                key={project.id}
                label={project.displayName}
                detail={
                  !here
                    ? t('bots.forkSettings.projectElsewhere', 'Its bots work on another computer')
                    : full
                      ? t(
                          'bots.forkSettings.projectFull',
                          'Has {{max}} bots, the most a project holds',
                          {
                            max: MAX_PROJECT_BOTS
                          }
                        )
                      : projectPlace(t, props, project.id)
                }
                value={on}
                disabled={props.disabled || !here || full}
                onChange={(assigned) =>
                  void props.write({
                    method: 'bots.fork.setBotProject',
                    params: { botId: props.bot.id, projectId: project.id, assigned }
                  })
                }
              />
            )
          })
        )}
      </SettingsSection>
    </>
  )
}

/** How many projects the bot is assigned to, of the computer's own. */
export function assignedProjectCount(settings: PhoneForkBotsSettings, botId: string): number {
  return Object.values(settings.projects).filter((project) => project.botIds.includes(botId)).length
}
