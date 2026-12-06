// A bot's Settings › Memory sharing, as the desktop's ForkBotMemorySharing: whom the bot shares its
// whole memory with, chosen only by the owner. A draft shows what saving does to other bots' settings
// (the sync rules) before Save; the agents switch saves at once, as on the desktop.
import { useState, type ReactNode } from 'react'
import {
  DEFAULT_MEMORY_SHARING,
  type ForkMemorySharing,
  type ForkMemorySharingMode
} from '../../../../src/shared/fork-bots/fork-memory-sharing-types'
import { planMemorySharingChange } from '../../../../src/shared/fork-bots/fork-memory-sharing-plan'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { CheckRow, SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import type { Translate } from '../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../../settings/settings-screen-frame'
import type { PhoneForkBotsSettings } from './fork-bot-settings-operations'
import type { ForkLocalProject } from './use-fork-local-projects'
import type { ForkBotSettingWrite } from './use-fork-bot-settings'

const MODES: readonly ForkMemorySharingMode[] = ['all', 'chosen', 'project', 'none']

type NamedBot = { id: string; name: string }

export function memorySharingModeLabel(t: Translate, mode: ForkMemorySharingMode): string {
  switch (mode) {
    case 'all':
      return t('bots.forkSettings.sharingAll', 'All bots')
    case 'chosen':
      return t('bots.forkSettings.sharingChosen', 'Chosen bots and projects')
    case 'project':
      return t('bots.forkSettings.sharingProject', 'Bots on the same project')
    case 'none':
      return t('bots.forkSettings.sharingNone', 'No bots')
  }
}

export function savedMemorySharing(
  settings: PhoneForkBotsSettings,
  botId: string
): ForkMemorySharing {
  return settings.botMemorySharing[botId] ?? DEFAULT_MEMORY_SHARING
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

const sameSharing = (a: ForkMemorySharing, b: ForkMemorySharing) =>
  a.mode === b.mode && sameList(a.bots, b.bots) && sameList(a.projects, b.projects)

const toggled = (list: readonly string[], id: string, on: boolean) =>
  on ? [...list.filter((entry) => entry !== id), id] : list.filter((entry) => entry !== id)

/** What saving does to the other bots' settings, one sentence each. */
function otherBotEffects(
  t: Translate,
  next: ForkMemorySharing,
  bot: NamedBot,
  bots: readonly NamedBot[],
  current: (botId: string) => ForkMemorySharing
): string[] {
  const plan = planMemorySharingChange({
    botId: bot.id,
    next,
    current,
    liveBots: bots.map((entry) => entry.id)
  })
  const nameOf = (id: string) => bots.find((entry) => entry.id === id)?.name ?? id
  return [...plan].flatMap(([id, after]) => {
    if (id === bot.id) {
      return []
    }
    const other = nameOf(id)
    if (current(id).mode === 'none' && after.mode === 'chosen') {
      return [
        t(
          'bots.forkSettings.effectOpens',
          '{{other}} changes from No bots to Chosen bots, with {{bot}}.',
          { other, bot: bot.name }
        )
      ]
    }
    return after.bots.includes(bot.id)
      ? [
          t('bots.forkSettings.effectAdds', '{{other}} adds {{bot}} to the bots it chose.', {
            other,
            bot: bot.name
          })
        ]
      : [
          t('bots.forkSettings.effectDrops', '{{other}} drops {{bot}} from the bots it chose.', {
            other,
            bot: bot.name
          })
        ]
  })
}

export function MobileForkBotMemorySharingPage(props: {
  bot: NamedBot & { agent: string }
  /** Every bot on its computer, this one included. */
  bots: readonly NamedBot[]
  projects: readonly ForkLocalProject[]
  settings: PhoneForkBotsSettings
  locked: boolean
  busy: boolean
  banner: ReactNode
  write: ForkBotSettingWrite
  onBack: { label: string; onPress: () => void }
}) {
  const t = useMobileTranslation()
  const { bot, settings } = props
  const current = (botId: string) => savedMemorySharing(settings, botId)
  const saved = current(bot.id)
  // The draft follows the saved setting until changed here; a save elsewhere resets it, as the desktop's.
  const [draft, setDraft] = useState<{ base: ForkMemorySharing; next: ForkMemorySharing } | null>(
    null
  )
  const next = draft && sameSharing(draft.base, saved) ? draft.next : saved
  const setNext = (change: ForkMemorySharing) => setDraft({ base: saved, next: change })
  const changed = !sameSharing(next, saved)
  const effects = changed ? otherBotEffects(t, next, bot, props.bots, current) : []
  const others = props.bots.filter((other) => other.id !== bot.id)
  const disabled = props.locked || props.busy
  const save = () =>
    void props
      .write({ method: 'bots.fork.setBotMemorySharing', params: { botId: bot.id, ...next } })
      .then((ok) => {
        if (ok) {
          props.onBack.onPress()
        }
      })
  const enforcement =
    bot.agent === 'claude'
      ? t(
          'bots.forkSettings.enforcementClaude',
          'Orca’s own commands follow this. {{bot}}’s file tools, and its agents’, never open another bot’s folder or chat logs. Its shell commands are not kept out: a script it runs can still read another bot’s memory files. With any choice but All bots, or with its agents left out, it can start only Claude Code chat agents.',
          { bot: bot.name }
        )
      : t(
          'bots.forkSettings.enforcementOther',
          'Orca’s own commands follow this. {{bot}} is not powered by Claude Code, so Orca cannot keep its own file reads out of other bots’ folders. With any choice but All bots, or with its agents left out, it can start only Claude Code chat agents, which Orca does keep out.',
          { bot: bot.name }
        )
  return (
    <>
      <SheetHeader
        title={t('bots.forkSettings.memorySharing', 'Memory sharing')}
        onBack={props.onBack}
        trailing={{
          label: t('bots.forkSettings.save', 'Save'),
          onPress: save,
          disabled: disabled || !changed,
          busy: props.busy
        }}
      />
      {props.banner}
      <SettingsSection
        first
        radioGroup
        title={t('bots.forkSettings.shareWith', 'Share memory with')}
      >
        {MODES.map((mode) => (
          <CheckRow
            key={mode}
            label={memorySharingModeLabel(t, mode)}
            radio
            checked={next.mode === mode}
            disabled={disabled}
            onPress={() => setNext({ ...next, mode })}
          />
        ))}
      </SettingsSection>
      {next.mode === 'chosen' && others.length > 0 ? (
        <SettingsSection title={t('bots.forkSettings.bots', 'Bots')}>
          {others.map((other) => (
            <SwitchRow
              key={other.id}
              label={other.name}
              value={next.bots.includes(other.id)}
              disabled={disabled}
              onChange={(on) => setNext({ ...next, bots: toggled(next.bots, other.id, on) })}
            />
          ))}
        </SettingsSection>
      ) : null}
      {next.mode === 'chosen' && props.projects.length > 0 ? (
        <SettingsSection
          title={t('bots.forkSettings.projects', 'Projects')}
          footer={t('bots.forkSettings.projectsDetail', 'The bots assigned to each project now.')}
        >
          {props.projects.map((project) => (
            <SwitchRow
              key={project.id}
              label={project.displayName}
              value={next.projects.includes(project.id)}
              disabled={disabled}
              onChange={(on) =>
                setNext({ ...next, projects: toggled(next.projects, project.id, on) })
              }
            />
          ))}
        </SettingsSection>
      ) : null}
      {changed ? (
        <SettingsNote>
          {effects.length > 0
            ? [t('bots.forkSettings.effectsTitle', 'Saving also changes:'), ...effects].join('\n')
            : t('bots.forkSettings.noEffects', 'Saving changes no other bot’s setting.')}
        </SettingsNote>
      ) : null}
      <SettingsSection
        footer={`${t(
          'bots.forkSettings.bothWays',
          'Sharing goes both ways: two bots read each other’s memory only when each one’s choice lets the other in. A bot on No bots stays closed until you choose it here by name.'
        )} ${enforcement}${
          settings.assistantBotId && settings.assistantBotId !== bot.id
            ? ` ${t('bots.forkSettings.assistantReads', 'Your assistant reads this bot, whatever this says.')}`
            : ''
        }`}
      >
        <SwitchRow
          label={t('bots.forkSettings.shareWithAgents', 'Share with the agents it starts')}
          detail={t(
            'bots.forkSettings.shareWithAgentsDetail',
            'Off: they cannot read its memory, or memory shared with it.'
          )}
          value={!settings.botMemoryAgentsOff.includes(bot.id)}
          disabled={disabled}
          onChange={(on) =>
            void props.write({
              method: 'bots.fork.setBotMemoryAgents',
              params: { botId: bot.id, on }
            })
          }
        />
      </SettingsSection>
    </>
  )
}
