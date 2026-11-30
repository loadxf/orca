// A bot's settings › Plugins (plan 5.5): a switch per Claude Code plugin for a Claude-powered bot,
// passed to its chats at launch. Bots powered by anything else get no per-plugin section.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { Switch } from '../ui/switch'
import { SettingsInsetGroup, SettingsInsetRow } from '../bots/settings-view/BotSettingsRows'
import type { Bot } from '../../../../shared/bot-types'
import type {
  ForkBotsSettings,
  ForkClaudePlugin
} from '../../../../shared/fork-bots/fork-bots-settings-types'
import { writeForkBotsSetting } from './use-fork-bots-settings'

/** The Claude Code plugins installed on this computer; null until read or when the read fails. */
function useClaudePlugins(): ForkClaudePlugin[] | null {
  const [plugins, setPlugins] = useState<ForkClaudePlugin[] | null>(null)
  useEffect(() => {
    let current = true
    void callRuntimeRpc<{ plugins: ForkClaudePlugin[] }>(
      ownBotHost().target,
      'bots.fork.claudePlugins'
    )
      .then((answer) => current && setPlugins(answer.plugins))
      .catch(() => current && setPlugins(null))
    return () => {
      current = false
    }
  }, [])
  return plugins
}

function ClaudePluginSwitches({
  bot,
  settings
}: {
  bot: Bot
  settings: ForkBotsSettings
}): React.JSX.Element | null {
  const t = useTranslate()
  const plugins = useClaudePlugins()
  if (!plugins || plugins.length === 0) {
    return null
  }
  const choices = settings.botClaudePlugins[bot.id] ?? {}
  return (
    <SettingsInsetGroup
      title={t('fork.bots.plugins.claudeTitle', 'Claude Code plugins')}
      foot={t(
        'fork.bots.plugins.claudeFoot',
        'Applied when its chats start. A plugin switched off brings none of its skills, hooks or tool servers. Only you can change these; a bot cannot.'
      )}
    >
      {plugins.map((plugin) => {
        const choice = choices[plugin.id]
        const on = choice ?? plugin.enabled
        const source = plugin.marketplace
        const detail =
          choice === undefined
            ? plugin.enabled
              ? t('fork.bots.plugins.followsOn', '{{source}}; on, as your account', { source })
              : t('fork.bots.plugins.followsOff', '{{source}}; off, as your account', { source })
            : t('fork.bots.plugins.ownChoice', '{{source}}; set for {{bot}}', {
                source,
                bot: bot.name
              })
        return (
          <SettingsInsetRow
            key={plugin.id}
            title={plugin.name}
            detail={detail}
            end={
              <Switch
                size="compact"
                className="after:absolute after:-inset-2"
                checked={on}
                aria-label={plugin.id}
                onCheckedChange={(next) =>
                  void writeForkBotsSetting('bots.fork.setBotClaudePlugin', {
                    botId: bot.id,
                    plugin: plugin.id,
                    // Back to the account's choice rather than a copy of it.
                    on: next === plugin.enabled ? null : next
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

export function ForkBotPlugins({
  bot,
  settings
}: {
  bot: Bot
  settings: ForkBotsSettings
}): React.JSX.Element | null {
  return bot.agent === 'claude' ? <ClaudePluginSwitches bot={bot} settings={settings} /> : null
}
