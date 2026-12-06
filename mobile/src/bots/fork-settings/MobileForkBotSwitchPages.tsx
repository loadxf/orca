// A bot's Settings › Agents it starts › Skills from linked projects and Plugins, as the desktop's
// ForkBotSkillSwitches and ForkBotPlugins: one switch each, saved on the bot's host as it flips.
import type { ReactNode } from 'react'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsEmptyRow, SettingsSection } from '../../settings/settings-screen-frame'
import { SettingsReadPending } from '../../settings/SettingsReadPending'
import type { SettingsHostRead } from '../../settings/use-settings-host-read'
import type { PhoneClaudePlugin, PhoneForkBotsSettings } from './fork-bot-settings-operations'
import type { ForkBotSettingWrite } from './use-fork-bot-settings'

type PageProps = {
  bot: { id: string; name: string }
  settings: PhoneForkBotsSettings
  disabled: boolean
  banner: ReactNode
  write: ForkBotSettingWrite
  onBack: { label: string; onPress: () => void }
}

/** One skill of a project the bot links, on this computer. */
export type ForkLinkedSkill = { repoId: string; project: string; name: string }

export function MobileForkBotSkillsPage(props: PageProps & { skills: readonly ForkLinkedSkill[] }) {
  const t = useMobileTranslation()
  const off = props.settings.botSkillsOff[props.bot.id] ?? []
  return (
    <>
      <SheetHeader
        title={t('bots.forkSettings.linkedSkills', 'Skills from linked projects')}
        onBack={props.onBack}
      />
      {props.banner}
      <SettingsSection
        first
        footer={t(
          'bots.forkSettings.linkedSkillsDetail',
          'Its chats load only the skills switched on. Only you can change these; a bot cannot. {{bot}}’s own skills are in its folder, which it edits itself, so they have no switch.',
          { bot: props.bot.name }
        )}
      >
        {props.skills.map((skill) => (
          <SwitchRow
            key={`${skill.repoId}/${skill.name}`}
            label={skill.name}
            detail={skill.project}
            value={
              !off.some((entry) => entry.repoId === skill.repoId && entry.skill === skill.name)
            }
            disabled={props.disabled}
            onChange={(on) =>
              void props.write({
                method: 'bots.fork.setBotSkill',
                params: {
                  botId: props.bot.id,
                  repoId: skill.repoId,
                  skill: skill.name,
                  on
                }
              })
            }
          />
        ))}
      </SettingsSection>
    </>
  )
}

function ClaudePluginRows(
  props: PageProps & { plugins: SettingsHostRead<readonly PhoneClaudePlugin[]> }
) {
  const t = useMobileTranslation()
  const choices = props.settings.botClaudePlugins[props.bot.id] ?? {}
  const plugins = props.plugins.value
  if (!plugins) {
    return (
      <SettingsReadPending
        read={props.plugins}
        loading={t('bots.forkSettings.pluginsLoading', 'Reading plugins…')}
        failed={t('bots.forkSettings.pluginsFailed', 'Couldn’t read the plugins.')}
      />
    )
  }
  if (plugins.length === 0) {
    return (
      <SettingsEmptyRow>
        {t('bots.forkSettings.noPlugins', 'No Claude Code plugins are installed on this computer.')}
      </SettingsEmptyRow>
    )
  }
  const rows = plugins.map((plugin) => {
    const choice = choices[plugin.id]
    const source = plugin.marketplace
    return (
      <SwitchRow
        key={plugin.id}
        label={plugin.name}
        detail={
          choice === undefined
            ? plugin.enabled
              ? t('bots.forkSettings.followsOn', '{{source}}; on, as your account', { source })
              : t('bots.forkSettings.followsOff', '{{source}}; off, as your account', { source })
            : t('bots.forkSettings.ownChoice', '{{source}}; set for {{bot}}', {
                source,
                bot: props.bot.name
              })
        }
        value={choice ?? plugin.enabled}
        disabled={props.disabled}
        accessibilityLabel={plugin.id}
        onChange={(on) =>
          void props.write({
            method: 'bots.fork.setBotClaudePlugin',
            params: {
              botId: props.bot.id,
              plugin: plugin.id,
              // Back to the account's choice rather than a copy of it.
              on: on === plugin.enabled ? null : on
            }
          })
        }
      />
    )
  })
  return <>{rows}</>
}

export function MobileForkBotPluginsPage(
  props: PageProps & { agent: string; plugins: SettingsHostRead<readonly PhoneClaudePlugin[]> }
) {
  const t = useMobileTranslation()
  const claude = props.agent === 'claude'
  return (
    <>
      <SheetHeader
        title={
          claude
            ? t('bots.forkSettings.claudePlugins', 'Claude Code plugins')
            : t('bots.forkSettings.codexPlugins', 'Codex plugins')
        }
        onBack={props.onBack}
      />
      {props.banner}
      <SettingsSection
        first
        footer={
          claude
            ? t(
                'bots.forkSettings.claudePluginsDetail',
                'Applied when its chats, and the Claude Code agents it starts, start. A plugin switched off brings none of its skills, hooks or tool servers. Only you can change these; a bot cannot.'
              )
            : t(
                'bots.forkSettings.codexPluginsDetail',
                'All on or all off for its chats and the Codex agents it starts, from when they start: Codex cannot switch single plugins off for one chat. Only you can change this; a bot cannot.'
              )
        }
      >
        {claude ? (
          <ClaudePluginRows {...props} />
        ) : (
          <SwitchRow
            label={t('bots.forkSettings.plugins', 'Plugins')}
            detail={t(
              'bots.forkSettings.codexAllDetail',
              'Every Codex plugin installed on this computer'
            )}
            value={!props.settings.botCodexPluginsOff.includes(props.bot.id)}
            disabled={props.disabled}
            onChange={(on) =>
              void props.write({
                method: 'bots.fork.setBotCodexPlugins',
                params: { botId: props.bot.id, on }
              })
            }
          />
        )}
      </SettingsSection>
    </>
  )
}
