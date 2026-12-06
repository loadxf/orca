// A project's Leader, one bot's "reports to", and its Instructions, each a page of its own under the
// project, as the desktop's pickers and saved text editor (shared with a bot's agent rules).
import type { RefObject } from 'react'
import { MobileForkSavedTextPage } from '../../bots/fork-settings/MobileForkSavedTextPage'
import { MAX_PROJECT_INSTRUCTIONS_LENGTH } from '../../../../src/shared/fork-bots/fork-bots-settings-types'
import { CheckRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsSection } from '../settings-screen-frame'
import { projectHierarchy, type ProjectPageProps } from './ComputerProjectBotsPage'

export function ProjectLeaderPage(props: ProjectPageProps & { done: () => void }) {
  const t = useMobileTranslation()
  const { botIds, hierarchy } = projectHierarchy(props)
  const pick = (botId: string | null) =>
    void props
      .write({
        method: 'bots.fork.setProjectLeader',
        params: { projectId: props.project.id, botId }
      })
      .then((ok) => ok && props.done())
  return (
    <SettingsSection first radioGroup title={t('settings.computer.leader', 'Leader')}>
      <CheckRow
        label={t('settings.computer.noLeader', 'No leader')}
        radio
        checked={hierarchy.leaderBotId === null}
        disabled={props.disabled}
        onPress={() => pick(null)}
      />
      {props.bots
        .filter((bot) => botIds.includes(bot.id))
        .map((bot) => (
          <CheckRow
            key={bot.id}
            label={bot.name}
            radio
            checked={hierarchy.leaderBotId === bot.id}
            disabled={props.disabled}
            onPress={() => pick(bot.id)}
          />
        ))}
    </SettingsSection>
  )
}

export function ProjectReportsToPage(
  props: ProjectPageProps & { botId: string; done: () => void }
) {
  const t = useMobileTranslation()
  const { botIds } = projectHierarchy(props)
  const project = props.settings.projects[props.project.id]
  const override = project?.reportsTo[props.botId]
  // A default naming a bot not on this project leaves this bot reporting to no one here.
  const fallback = botIds.find((id) => id === props.settings.botReportsTo[props.botId])
  const nameOf = (id: string) => props.bots.find((bot) => bot.id === id)?.name ?? id
  const noOne = t('bots.forkSettings.noOne', 'No one (you)')
  const pick = (reportsTo: 'default' | 'none' | { botId: string }) =>
    void props
      .write({
        method: 'bots.fork.setProjectReportsTo',
        params: { projectId: props.project.id, botId: props.botId, reportsTo }
      })
      .then((ok) => ok && props.done())
  return (
    <SettingsSection
      first
      radioGroup
      title={t('settings.computer.reportsToOf', '{{bot}} reports to', { bot: nameOf(props.botId) })}
    >
      <CheckRow
        label={t('settings.computer.reportsToDefault', 'Default: {{bot}}', {
          bot: fallback ? nameOf(fallback) : noOne
        })}
        radio
        checked={override === undefined}
        disabled={props.disabled}
        onPress={() => pick('default')}
      />
      <CheckRow
        label={noOne}
        radio
        checked={override === null}
        disabled={props.disabled}
        onPress={() => pick('none')}
      />
      {botIds
        .filter((id) => id !== props.botId)
        .map((id) => (
          <CheckRow
            key={id}
            label={nameOf(id)}
            radio
            checked={override === id}
            disabled={props.disabled}
            onPress={() => pick({ botId: id })}
          />
        ))}
    </SettingsSection>
  )
}

export function ProjectInstructionsPage(
  props: ProjectPageProps & {
    done: () => void
    busy: boolean
    leave: RefObject<(() => void) | null>
  }
) {
  const t = useMobileTranslation()
  return (
    <MobileForkSavedTextPage
      title={t('settings.computer.instructions', 'Instructions')}
      placeholder={t(
        'settings.computer.instructionsPlaceholder',
        'For example: open a draft pull request for every change.'
      )}
      detail={t(
        'settings.computer.instructionsDetail',
        'Every assigned bot is told this when it works on this project.'
      )}
      maxLength={MAX_PROJECT_INSTRUCTIONS_LENGTH}
      saved={props.settings.projects[props.project.id]?.instructions ?? ''}
      save={(text) =>
        props.write({
          method: 'bots.fork.setProjectInstructions',
          params: { projectId: props.project.id, text }
        })
      }
      locked={props.disabled}
      busy={props.busy}
      banner={null}
      onBack={props.done}
      embeddedLeave={props.leave}
    />
  )
}
