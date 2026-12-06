// Settings › a computer › Bots › Projects, as the desktop's Settings › Bots › Default computer and each
// Project Settings › Bots: owner-only settings for how the computer's bots work on its projects.
import { useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import { projectComputerRunsBots } from '../../../../src/shared/fork-bots/fork-project-computer'
import { useForkBotSettings } from '../../bots/fork-settings/use-fork-bot-settings'
import { useForkLocalProjects } from '../../bots/fork-settings/use-fork-local-projects'
import { TransientToast, useTransientToast } from '../../components/feedback/TransientToast'
import { ListRow } from '../../components/list/ListGroup'
import { CheckRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useBackClaim } from '../../navigation/use-back-claim'
import { useHostLabelById } from '../../new-workspace/use-host-label-by-id'
import { SettingsReadPending } from '../SettingsReadPending'
import {
  SettingsEmptyRow,
  SettingsNote,
  SettingsScreen,
  SettingsSection
} from '../settings-screen-frame'
import {
  ComputerProjectBotsPage,
  projectComputerOf,
  type ProjectSubPage
} from './ComputerProjectBotsPage'
import {
  ProjectInstructionsPage,
  ProjectLeaderPage,
  ProjectReportsToPage
} from './ComputerProjectSubPages'
import { ComputerNotFound } from './ComputerNotFound'
import { useComputerSettings } from './use-computer-settings'

type Page = { projectId: string; sub: ProjectSubPage | null }

export function ComputerProjectsScreen({ hostId }: { hostId: string }) {
  const t = useMobileTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { message, showToast } = useTransientToast()
  const computer = useComputerSettings(hostId)
  const client = computer.online ? computer.client : null
  const fork = useForkBotSettings(client, true, computer.reads, showToast)
  const projects = useForkLocalProjects(client, computer.reads)
  const labels = useHostLabelById(computer.client, computer.online, hostId)
  const [page, setPage] = useState<Page | null>(null)
  // The open instructions page's own leave, which asks before an edit is dropped.
  const instructionsLeave = useRef<(() => void) | null>(null)
  const back = () => (page?.sub ? setPage({ projectId: page.projectId, sub: null }) : setPage(null))
  useBackClaim(
    page
      ? () => {
          back()
          return true
        }
      : null
  )
  const labelOf = (id: ExecutionHostId) =>
    id === LOCAL_EXECUTION_HOST_ID ? (computer.host?.name ?? id) : (labels.get(id) ?? id)
  const bots = computer.bots?.kind === 'bots' ? computer.bots.bots : []
  const settings = fork.settings
  const project = page && projects.value?.find((entry) => entry.id === page.projectId)
  const shared =
    settings && project
      ? {
          project,
          settings,
          bots,
          labelOf,
          disabled: !computer.online || fork.busy,
          write: fork.write
        }
      : null
  const done = () => page && setPage({ projectId: page.projectId, sub: null })
  const computers: ExecutionHostId[] = [
    LOCAL_EXECUTION_HOST_ID,
    ...[...labels.keys()].filter((id) => id !== LOCAL_EXECUTION_HOST_ID)
  ]

  let body
  if (computer.unknown) {
    body = <ComputerNotFound />
  } else if (fork.unavailable) {
    body = (
      <SettingsSection first>
        <SettingsEmptyRow>
          {t(
            'settings.computer.projectsUpdate',
            'Update Orca on {{computer}} to change how its bots work on projects from the phone.',
            { computer: computer.host?.name ?? '' }
          )}
        </SettingsEmptyRow>
      </SettingsSection>
    )
  } else if (shared && page?.sub === 'leader') {
    body = <ProjectLeaderPage {...shared} done={done} />
  } else if (shared && page?.sub === 'instructions') {
    body = (
      <ProjectInstructionsPage {...shared} busy={fork.busy} leave={instructionsLeave} done={done} />
    )
  } else if (shared && page?.sub && typeof page.sub === 'object') {
    body = <ProjectReportsToPage {...shared} botId={page.sub.reportsOf} done={done} />
  } else if (shared) {
    body = (
      <ComputerProjectBotsPage
        {...shared}
        open={(sub) => setPage({ projectId: shared.project.id, sub })}
      />
    )
  } else if (!computer.online && (!settings || !projects.value)) {
    // Offline with nothing read yet: the offline note says it all, with no endless spinner.
    body = null
  } else {
    body = (
      <>
        <SettingsSection
          first
          radioGroup
          title={t('settings.computer.defaultComputer', 'Default computer')}
          footer={
            computers.length > 1
              ? t(
                  'settings.computer.defaultComputerMany',
                  'Projects use this computer for their bots unless they name their own. Bots run on this computer only for now.'
                )
              : t(
                  'settings.computer.defaultComputerOne',
                  'Orca knows one computer, so projects use it for their bots.'
                )
          }
        >
          {computers.map((id) => (
            <CheckRow
              key={id}
              label={
                projectComputerRunsBots(id)
                  ? labelOf(id)
                  : t('settings.computer.notForBots', '{{computer}} (not available for bots yet)', {
                      computer: labelOf(id)
                    })
              }
              radio
              checked={(settings?.defaultComputer ?? LOCAL_EXECUTION_HOST_ID) === id}
              disabled={
                !settings ||
                !computer.online ||
                fork.busy ||
                computers.length < 2 ||
                !projectComputerRunsBots(id)
              }
              onPress={() =>
                void fork.write({
                  method: 'bots.fork.setDefaultComputer',
                  params: { computer: id }
                })
              }
            />
          ))}
        </SettingsSection>
        <SettingsSection title={t('settings.computer.botProjects', 'Projects')}>
          {!projects.value || !settings ? (
            <SettingsReadPending
              // Whichever read is still out or failed: the owner settings first.
              read={settings ? projects : fork.read}
              loading={t('bots.forkSettings.projectsLoading', 'Reading projects…')}
              failed={t('bots.forkSettings.projectsFailed', 'Couldn’t read the projects.')}
            />
          ) : projects.value.length === 0 ? (
            <SettingsEmptyRow>
              {t('bots.forkSettings.noProjects', 'This computer has no projects yet.')}
            </SettingsEmptyRow>
          ) : (
            projects.value.map((entry) => {
              const assigned = settings.projects[entry.id]?.botIds.length ?? 0
              return (
                <ListRow
                  key={entry.id}
                  title={entry.displayName}
                  value={
                    projectComputerRunsBots(projectComputerOf(settings, entry).computer)
                      ? t('bots.forkSettings.assigned', '{{count}} assigned', {
                          count: assigned,
                          defaultValue_one: '{{count}} assigned'
                        })
                      : t('settings.computer.elsewhere', 'Elsewhere')
                  }
                  navigates
                  onPress={() => setPage({ projectId: entry.id, sub: null })}
                />
              )
            })
          )}
        </SettingsSection>
      </>
    )
  }
  return (
    <SettingsScreen
      title={project?.displayName ?? t('settings.computer.botProjects', 'Projects')}
      onBack={() =>
        instructionsLeave.current ? instructionsLeave.current() : page ? back() : router.back()
      }
      overlays={<TransientToast message={message} bottomInset={insets.bottom} />}
    >
      {computer.online || computer.unknown ? null : (
        <SettingsNote>
          {t(
            'settings.computer.offlineKept',
            'This computer is offline. What shows is as it was; changes wait until it’s back.'
          )}
        </SettingsNote>
      )}
      {body}
    </SettingsScreen>
  )
}
