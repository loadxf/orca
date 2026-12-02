// A bot's settings › Memory sharing (plan 9.1-9.3): whom the bot shares its whole memory with, chosen
// only by the owner (decision 12). A draft shows what saving it does to other bots' settings (the sync
// rules) before Save, and the group says plainly how far Orca can hold the setting for this bot.
import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useHostBots } from '@/lib/bot-catalog'
import { Button } from '../ui/button'
import { Switch } from '../ui/switch'
import { SettingsInsetGroup, SettingsInsetRow } from '../bots/settings-view/BotSettingsRows'
import type { Bot } from '../../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { ForkBotsSettings } from '../../../../shared/fork-bots/fork-bots-settings-types'
import {
  DEFAULT_MEMORY_SHARING,
  type ForkMemorySharing,
  type ForkMemorySharingMode
} from '../../../../shared/fork-bots/fork-memory-sharing-types'
import { planMemorySharingChange } from '../../../../shared/fork-bots/fork-memory-sharing-plan'
import { useLocalProjects } from './use-bot-chat-projects'
import { ForkBotChoiceSelect } from './ForkBotChoiceSelect'
import { writeForkBotsSetting } from './use-fork-bots-settings'

type Translate = ReturnType<typeof useTranslate>

const MODES: readonly ForkMemorySharingMode[] = ['all', 'chosen', 'project', 'none']

function modeLabel(t: Translate, mode: ForkMemorySharingMode): string {
  switch (mode) {
    case 'all':
      return t('fork.bots.memorySharing.all', 'All bots')
    case 'chosen':
      return t('fork.bots.memorySharing.chosen', 'Chosen bots and projects')
    case 'project':
      return t('fork.bots.memorySharing.project', 'Bots on the same project')
    case 'none':
      return t('fork.bots.memorySharing.none', 'No bots')
  }
}

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id) => b.includes(id))

const sameSharing = (a: ForkMemorySharing, b: ForkMemorySharing): boolean =>
  a.mode === b.mode && sameList(a.bots, b.bots) && sameList(a.projects, b.projects)

/** What saving does to the other bots' settings, one sentence each. */
function otherBotEffects(
  t: Translate,
  plan: Map<string, ForkMemorySharing>,
  bot: Bot,
  current: (botId: string) => ForkMemorySharing,
  nameOf: (botId: string) => string
): string[] {
  return [...plan].flatMap(([id, next]) => {
    if (id === bot.id) {
      return []
    }
    const before = current(id)
    const other = nameOf(id)
    if (before.mode === 'none' && next.mode === 'chosen') {
      return [
        t(
          'fork.bots.memorySharing.effectOpens',
          '{{other}} changes from No bots to Chosen bots, with {{bot}}.',
          { other, bot: bot.name }
        )
      ]
    }
    return next.bots.includes(bot.id)
      ? [
          t('fork.bots.memorySharing.effectAdds', '{{other}} adds {{bot}} to the bots it chose.', {
            other,
            bot: bot.name
          })
        ]
      : [
          t(
            'fork.bots.memorySharing.effectDrops',
            '{{other}} drops {{bot}} from the bots it chose.',
            { other, bot: bot.name }
          )
        ]
  })
}

function enforcementNote(t: Translate, bot: Bot): string {
  return bot.agent === 'claude'
    ? t(
        'fork.bots.memorySharing.footClaude',
        'Orca’s own commands follow this. {{bot}}’s file tools, and its agents’, never open another bot’s folder or chat logs: memory shared with it comes through Orca, which leaves out what was written for someone else. Its shell commands are not kept out, on any system: a script it runs can still read another bot’s memory files. With any choice but All bots, or with its agents left out, it can start only Claude Code chat agents.',
        { bot: bot.name }
      )
    : t(
        'fork.bots.memorySharing.footOther',
        'Orca’s own commands follow this. {{bot}} is not powered by Claude Code, so Orca cannot keep its own file reads out of other bots’ folders: it can still read another bot’s memory files directly. With any choice but All bots, or with its agents left out, it can start only Claude Code chat agents, which Orca does keep out.',
        { bot: bot.name }
      )
}

export function ForkBotMemorySharing({
  bot,
  settings
}: {
  bot: Bot
  settings: ForkBotsSettings
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  const projects = useLocalProjects()
  const current = (botId: string): ForkMemorySharing =>
    settings.botMemorySharing[botId] ?? DEFAULT_MEMORY_SHARING
  const saved = current(bot.id)
  // The draft follows the saved setting until the owner changes it; a save elsewhere resets it.
  const [draft, setDraft] = useState<{ base: ForkMemorySharing; next: ForkMemorySharing } | null>(
    null
  )
  const [saving, setSaving] = useState(false)
  const next = draft && sameSharing(draft.base, saved) ? draft.next : saved
  const changed = !sameSharing(next, saved)
  const edit = (change: Partial<ForkMemorySharing>): void =>
    setDraft({ base: saved, next: { ...next, ...change } })
  const toggle = (list: readonly string[], id: string, on: boolean): string[] =>
    on ? [...list.filter((entry) => entry !== id), id] : list.filter((entry) => entry !== id)
  const others = bots.filter((other) => other.id !== bot.id)
  const nameOf = (botId: string): string => bots.find((entry) => entry.id === botId)?.name ?? botId
  const effects = changed
    ? otherBotEffects(
        t,
        planMemorySharingChange({
          botId: bot.id,
          next,
          current,
          liveBots: bots.map((entry) => entry.id)
        }),
        bot,
        current,
        nameOf
      )
    : []
  const title = t('fork.bots.memorySharing.shareWith', 'Share memory with')
  const save = (): void => {
    setSaving(true)
    void writeForkBotsSetting('bots.fork.setBotMemorySharing', { botId: bot.id, ...next })
      .then((ok) => {
        if (ok) {
          setDraft(null)
        }
      })
      .finally(() => setSaving(false))
  }
  return (
    <SettingsInsetGroup
      title={t('fork.bots.memorySharing.title', 'Memory sharing')}
      foot={`${t(
        'fork.bots.memorySharing.bothWays',
        'Sharing goes both ways: two bots read each other’s memory only when each one’s choice lets the other in. A bot on No bots stays closed until you choose it here by name.'
      )} ${enforcementNote(t, bot)}${
        // Decision A3: the assistant reads every bot's memory and chats, a "No bots" one included.
        settings.assistantBotId && settings.assistantBotId !== bot.id
          ? ` ${t('fork.bots.memorySharing.assistantReads', 'Your assistant reads this bot, whatever this says.')}`
          : ''
      }`}
    >
      <SettingsInsetRow
        title={title}
        detail={t('fork.bots.memorySharing.detail', 'Only you can change this; a bot cannot.')}
        end={
          <ForkBotChoiceSelect
            value={next.mode}
            ariaLabel={title}
            onChange={(value) => edit({ mode: MODES.find((mode) => mode === value) ?? 'all' })}
            choices={MODES.map((mode) => ({
              value: mode,
              label: modeLabel(t, mode)
            }))}
          />
        }
      />
      {next.mode === 'chosen'
        ? [
            ...others.map((other) => (
              <SettingsInsetRow
                key={`bot:${other.id}`}
                title={other.name}
                detail={t('fork.bots.memorySharing.botRow', 'Bot')}
                end={
                  <Switch
                    size="compact"
                    className="after:absolute after:-inset-2"
                    checked={next.bots.includes(other.id)}
                    aria-label={other.name}
                    onCheckedChange={(on) => edit({ bots: toggle(next.bots, other.id, on) })}
                  />
                }
              />
            )),
            ...projects.map((project) => (
              <SettingsInsetRow
                key={`project:${project.id}`}
                title={project.displayName}
                detail={t(
                  'fork.bots.memorySharing.projectRow',
                  'Project: the bots assigned to it now'
                )}
                end={
                  <Switch
                    size="compact"
                    className="after:absolute after:-inset-2"
                    checked={next.projects.includes(project.id)}
                    aria-label={project.displayName}
                    onCheckedChange={(on) =>
                      edit({ projects: toggle(next.projects, project.id, on) })
                    }
                  />
                }
              />
            ))
          ]
        : null}
      <SettingsInsetRow
        title={t('fork.bots.memorySharing.agents', 'Share with the agents it starts')}
        detail={t(
          'fork.bots.memorySharing.agentsDetail',
          'Off: they cannot read its memory, or memory shared with it.'
        )}
        end={
          <Switch
            size="compact"
            className="after:absolute after:-inset-2"
            checked={!settings.botMemoryAgentsOff.includes(bot.id)}
            aria-label={t('fork.bots.memorySharing.agents', 'Share with the agents it starts')}
            onCheckedChange={(on) =>
              void writeForkBotsSetting('bots.fork.setBotMemoryAgents', { botId: bot.id, on })
            }
          />
        }
      />
      {changed ? (
        <div data-settings-row="" className="space-y-2 px-3 py-3">
          <p className="text-xs text-muted-foreground">
            {effects.length > 0
              ? t('fork.bots.memorySharing.effectsTitle', 'Saving also changes:')
              : t('fork.bots.memorySharing.noEffects', 'Saving changes no other bot’s setting.')}
          </p>
          {effects.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-xs">
              {effects.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={saving} onClick={() => setDraft(null)}>
              {t('fork.bots.savedText.revert', 'Revert')}
            </Button>
            <Button size="sm" disabled={saving} onClick={save}>
              {t('fork.bots.savedText.save', 'Save')}
            </Button>
          </div>
        </div>
      ) : null}
    </SettingsInsetGroup>
  )
}
