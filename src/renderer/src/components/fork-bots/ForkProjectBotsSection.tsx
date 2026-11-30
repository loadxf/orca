// Project Settings › Bots (plan 6.2): the project's computer, assigned bots, hierarchy, instructions and
// the memory shortcut. Only the owner changes these; the host refuses a bot's own session.
import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { selectBotsEnabled } from '@/lib/bots-enabled'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { HostCombobox } from '../host-picker/HostCombobox'
import { SettingsGroup } from '../settings/section-layout/SettingsGroup'
import { SettingsRow } from '../settings/form-controls/SettingsFormControls'
import { matchesSettingsSearch } from '../settings/search/settings-search'
import type { Project } from '../../../../shared/project/project-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import {
  effectiveProjectComputer,
  projectComputerRunsBots
} from '../../../../shared/fork-bots/fork-project-computer'
import { useForkBotsSettings, writeForkBotsSetting } from './use-fork-bots-settings'
import { useForkComputers } from './use-fork-computers'
import { ForkProjectAssignedBots } from './ForkProjectAssignedBots'
import { ForkProjectInstructions } from './ForkProjectInstructions'
import { ForkProjectHierarchy } from './ForkProjectHierarchy'
import { ForkProjectMemoryShortcut } from './ForkProjectMemoryShortcut'

// The option that clears the project's choice, so it follows the default computer.
const DEFAULT_VALUE = '__default_computer__'

function useProjectSetupHostIds(projectId: string): readonly ExecutionHostId[] {
  const setups = useAppStore((s) => s.projectHostSetups)
  return useMemo(
    () => [
      ...new Set(
        setups.filter((setup) => setup.projectId === projectId).map((setup) => setup.hostId)
      )
    ],
    [setups, projectId]
  )
}

export function ForkProjectBotsSection({
  project
}: {
  project: Project
}): React.JSX.Element | null {
  const t = useTranslate()
  const [botsEnabled, searchQuery] = useAppStore(
    useShallow((s) => [selectBotsEnabled(s), s.settingsSearchQuery] as const)
  )
  const settings = useForkBotsSettings()
  const computers = useForkComputers()
  const setupHostIds = useProjectSetupHostIds(project.id)
  const title = t('fork.bots.projectSettings.title', 'Bots')
  const computerLabel = t('fork.bots.projectSettings.computer', 'Computer')
  if (
    !botsEnabled ||
    isWebClientLocation() ||
    !matchesSettingsSearch(searchQuery, {
      title,
      keywords: [project.displayName, computerLabel]
    })
  ) {
    return null
  }
  const defaultComputer = settings?.defaultComputer ?? LOCAL_EXECUTION_HOST_ID
  const stored = settings?.projects[project.id]?.computer ?? null
  // A choice the project is no longer set up on falls back to the default, as the host reads it.
  const chosen = stored && setupHostIds.includes(stored) ? stored : null
  const computer = effectiveProjectComputer({ chosen, defaultComputer, setupHostIds })
  const defaultForProject = effectiveProjectComputer({
    chosen: null,
    defaultComputer,
    setupHostIds
  })
  const labelOf = (hostId: ExecutionHostId): string =>
    projectComputerRunsBots(hostId)
      ? computers.labelOf(hostId)
      : t('fork.bots.computer.notForBotsYet', '{{computer}} (not available for bots yet)', {
          computer: computers.labelOf(hostId)
        })
  return (
    <SettingsGroup
      title={title}
      description={t(
        'fork.bots.projectSettings.description',
        'How bots work on this project. Only you can change these; a bot cannot.'
      )}
    >
      <SettingsRow
        label={computerLabel}
        description={t(
          'fork.bots.projectSettings.computerDescription',
          'The computer this project’s bots work on, among the ones it is set up on.'
        )}
        control={
          <HostCombobox
            value={chosen ?? DEFAULT_VALUE}
            disabled={!settings || setupHostIds.length === 0}
            onChange={(next) =>
              void writeForkBotsSetting('bots.fork.setProjectComputer', {
                projectId: project.id,
                computer: next === DEFAULT_VALUE ? null : next
              })
            }
            options={[
              {
                id: DEFAULT_VALUE,
                label: t('fork.bots.projectSettings.defaultComputer', 'Default ({{computer}})', {
                  computer: computers.labelOf(defaultForProject ?? defaultComputer)
                })
              },
              ...setupHostIds.map((hostId) => ({ id: hostId, label: labelOf(hostId) }))
            ]}
            ariaLabel={computerLabel}
            size="sm"
            className="min-w-44"
          />
        }
      />
      {settings && projectComputerRunsBots(computer) ? (
        <>
          <ForkProjectAssignedBots
            projectId={project.id}
            assigned={settings.projects[project.id]?.botIds ?? []}
          />
          <ForkProjectHierarchy projectId={project.id} settings={settings} />
          <ForkProjectMemoryShortcut projectId={project.id} settings={settings} />
          <ForkProjectInstructions
            projectId={project.id}
            saved={settings.projects[project.id]?.instructions ?? ''}
          />
        </>
      ) : null}
      {settings && !projectComputerRunsBots(computer) ? (
        <p className="py-3 text-xs text-muted-foreground">
          {computer
            ? t(
                'fork.bots.projectSettings.notAvailable',
                'Bots are not available for projects on {{computer}} yet. They work on this computer only for now.',
                { computer: computers.labelOf(computer) }
              )
            : t(
                'fork.bots.projectSettings.notSetUp',
                'This project is not set up on any computer, so it has no bots.'
              )}
        </p>
      ) : null}
    </SettingsGroup>
  )
}
