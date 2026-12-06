// Settings › a computer › Projects › a project, as the desktop's Project Settings › Bots: the computer
// its bots work on, its assigned bots, hierarchy, shared memory and instructions. Owner-only.
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import { MAX_PROJECT_BOTS } from '../../../../src/shared/fork-bots/fork-bots-settings-types'
import { effectiveHierarchy } from '../../../../src/shared/fork-bots/fork-hierarchy'
import {
  DEFAULT_MEMORY_SHARING,
  type ForkMemorySharing
} from '../../../../src/shared/fork-bots/fork-memory-sharing-types'
import {
  planProjectMemoryShortcut,
  projectSharesMemory
} from '../../../../src/shared/fork-bots/fork-memory-sharing-plan'
import {
  effectiveProjectComputer,
  projectComputerRunsBots
} from '../../../../src/shared/fork-bots/fork-project-computer'
import type { PhoneForkBotsSettings } from '../../bots/fork-settings/fork-bot-settings-operations'
import type { ForkBotSettingWrite } from '../../bots/fork-settings/use-fork-bot-settings'
import type { ForkLocalProject } from '../../bots/fork-settings/use-fork-local-projects'
import {
  CheckRow,
  DrillRow,
  SwitchRow
} from '../../host-screen/workspace-options/workspace-option-rows'
import type { Translate } from '../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../settings-screen-frame'

type NamedBot = { id: string; name: string }

/** A page under a project: its leader, one bot's line, or its instructions. */
export type ProjectSubPage = 'leader' | 'instructions' | { reportsOf: string }

export type ProjectPageProps = {
  project: ForkLocalProject
  settings: PhoneForkBotsSettings
  /** The computer's bots, in its order. */
  bots: readonly NamedBot[]
  labelOf: (hostId: ExecutionHostId) => string
  disabled: boolean
  write: ForkBotSettingWrite
}

export function projectComputerOf(settings: PhoneForkBotsSettings, project: ForkLocalProject) {
  const stored = parseExecutionHostId(settings.projects[project.id]?.computer)?.id ?? null
  // A choice the project is no longer set up on falls back to the default, as the host reads it.
  const chosen = stored && project.setupHostIds.includes(stored) ? stored : null
  const defaultComputer =
    parseExecutionHostId(settings.defaultComputer)?.id ?? LOCAL_EXECUTION_HOST_ID
  return {
    chosen,
    computer: effectiveProjectComputer({
      chosen,
      defaultComputer,
      setupHostIds: project.setupHostIds
    }),
    defaultForProject:
      effectiveProjectComputer({
        chosen: null,
        defaultComputer,
        setupHostIds: project.setupHostIds
      }) ?? defaultComputer
  }
}

export function projectHierarchy(props: ProjectPageProps) {
  const project = props.settings.projects[props.project.id]
  const botIds = (project?.botIds ?? []).filter((id) => props.bots.some((bot) => bot.id === id))
  return {
    botIds,
    hierarchy: effectiveHierarchy({
      botIds,
      leaderBotId: project?.leaderBotId ?? null,
      overrides: project?.reportsTo ?? {},
      defaults: props.settings.botReportsTo
    })
  }
}

const nameIn = (bots: readonly NamedBot[], id: string) =>
  bots.find((bot) => bot.id === id)?.name ?? id

function memoryShortcut(t: Translate, props: ProjectPageProps, botIds: readonly string[]) {
  const projectId = props.project.id
  const current = (botId: string): ForkMemorySharing =>
    props.settings.botMemorySharing[botId] ?? DEFAULT_MEMORY_SHARING
  const on = projectSharesMemory({ projectId, botIds, current })
  const { plan, closed } = planProjectMemoryShortcut({ projectId, botIds, current, on: !on })
  const names = (ids: Iterable<string>) => [...ids].map((id) => nameIn(props.bots, id)).join(', ')
  const lines = [
    t(
      'settings.computer.projectMemoryDetail',
      'Writes each assigned bot’s own memory sharing; each bot’s page shows the result.'
    ),
    plan.size > 0
      ? on
        ? t(
            'settings.computer.projectMemoryWillDrop',
            'Turning this off takes the project out of the chosen projects of: {{bots}}.',
            { bots: names(plan.keys()) }
          )
        : t(
            'settings.computer.projectMemoryWillAdd',
            'Turning this on sets these bots to share with the project’s bots: {{bots}}.',
            { bots: names(plan.keys()) }
          )
      : null,
    closed.length > 0
      ? t(
          'settings.computer.projectMemoryClosed',
          'Set to No bots, so left as they are: {{bots}}. Open one on its own page.',
          { bots: names(closed) }
        )
      : null
  ].filter((line): line is string => line !== null)
  return { on, changes: plan.size > 0, detail: lines.join(' ') }
}

export function ComputerProjectBotsPage(
  props: ProjectPageProps & { open: (page: ProjectSubPage) => void }
) {
  const t = useMobileTranslation()
  const { project, settings } = props
  const { chosen, computer, defaultForProject } = projectComputerOf(settings, project)
  const runsBots = projectComputerRunsBots(computer)
  const { botIds, hierarchy } = projectHierarchy(props)
  const full = botIds.length >= MAX_PROJECT_BOTS
  const setBots = (next: readonly string[]) =>
    void props.write({
      method: 'bots.fork.setProjectBots',
      params: { projectId: project.id, botIds: [...next] }
    })
  const instructions = settings.projects[project.id]?.instructions ?? ''
  const memory = botIds.length >= 2 ? memoryShortcut(t, props, botIds) : null
  return (
    <>
      <SettingsSection
        first
        radioGroup
        title={t('settings.computer.projectComputer', 'Computer')}
        footer={t(
          'settings.computer.projectComputerDetail',
          'The computer this project’s bots work on, among the ones it is set up on.'
        )}
      >
        <CheckRow
          label={t('settings.computer.projectDefaultComputer', 'Default ({{computer}})', {
            computer: props.labelOf(defaultForProject)
          })}
          radio
          checked={chosen === null}
          disabled={props.disabled}
          onPress={() =>
            void props.write({
              method: 'bots.fork.setProjectComputer',
              params: { projectId: project.id, computer: null }
            })
          }
        />
        {project.setupHostIds.map((hostId) => (
          <CheckRow
            key={hostId}
            label={
              projectComputerRunsBots(hostId)
                ? props.labelOf(hostId)
                : t('settings.computer.notForBots', '{{computer}} (not available for bots yet)', {
                    computer: props.labelOf(hostId)
                  })
            }
            radio
            checked={chosen === hostId}
            disabled={props.disabled}
            onPress={() =>
              void props.write({
                method: 'bots.fork.setProjectComputer',
                params: { projectId: project.id, computer: hostId }
              })
            }
          />
        ))}
      </SettingsSection>
      {!runsBots ? (
        <SettingsNote>
          {t(
            'settings.computer.projectNoBots',
            'Bots work only for projects on this computer for now, so this project has no bots.'
          )}
        </SettingsNote>
      ) : (
        <>
          <SettingsSection
            title={t('settings.computer.assignedBots', 'Assigned bots')}
            footer={t(
              'settings.computer.assignedBotsDetail',
              'The bots that work on this project, up to {{max}}.',
              { max: MAX_PROJECT_BOTS }
            )}
          >
            {props.bots.map((bot) => {
              const on = botIds.includes(bot.id)
              return (
                <SwitchRow
                  key={bot.id}
                  label={bot.name}
                  value={on}
                  disabled={props.disabled || (!on && full)}
                  onChange={(next) =>
                    setBots(next ? [...botIds, bot.id] : botIds.filter((id) => id !== bot.id))
                  }
                />
              )
            })}
          </SettingsSection>
          {botIds.length > 0 ? (
            <SettingsSection
              title={t('settings.computer.hierarchy', 'Hierarchy')}
              footer={t(
                'settings.computer.hierarchyDetail',
                'Bots hand work down to the bots that report to them and report up to the bot they report to. A line set here replaces the bot’s default for this project.'
              )}
            >
              <DrillRow
                label={t('settings.computer.leader', 'Leader')}
                value={
                  hierarchy.leaderBotId
                    ? nameIn(props.bots, hierarchy.leaderBotId)
                    : t('settings.computer.noLeader', 'No leader')
                }
                onPress={() => props.open('leader')}
              />
              {botIds
                .filter((id) => id !== hierarchy.leaderBotId)
                .map((id) => {
                  const to = hierarchy.reportsTo[id]
                  return (
                    <DrillRow
                      key={id}
                      label={t('settings.computer.reportsToOf', '{{bot}} reports to', {
                        bot: nameIn(props.bots, id)
                      })}
                      value={
                        to ? nameIn(props.bots, to) : t('bots.forkSettings.noOne', 'No one (you)')
                      }
                      onPress={() => props.open({ reportsOf: id })}
                    />
                  )
                })}
            </SettingsSection>
          ) : null}
          {memory ? (
            <SettingsSection footer={memory.detail}>
              <SwitchRow
                label={t('settings.computer.projectMemory', 'Share memory among its bots')}
                value={memory.on}
                disabled={props.disabled || !memory.changes}
                onChange={(on) =>
                  void props.write({
                    method: 'bots.fork.setProjectMemorySharing',
                    params: { projectId: project.id, on }
                  })
                }
              />
            </SettingsSection>
          ) : null}
          <SettingsSection>
            <DrillRow
              label={t('settings.computer.instructions', 'Instructions')}
              value={instructions.trim() || t('bots.settings.none', 'None')}
              detail={instructions.trim() !== ''}
              onPress={() => props.open('instructions')}
            />
          </SettingsSection>
        </>
      )}
    </>
  )
}
