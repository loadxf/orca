// A bot's settings › Agents it starts (plan 5.3, 5.4): what every agent the bot's chats start takes on
// from it. Only the owner changes these (decision 28); only this computer's bots have them for now.
import { useTranslate } from '@/i18n/use-translate'
import { SettingsInsetGroup } from '../bots/settings-view/BotSettingsRows'
import type { Bot } from '../../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { MAX_BOT_AGENT_RULES_LENGTH } from '../../../../shared/fork-bots/fork-bots-settings-types'
import { ForkSavedTextEditor } from './ForkSavedTextEditor'
import { ForkBotSkillSwitches } from './ForkBotSkillSwitches'
import { ForkBotPlugins } from './ForkBotPlugins'
import { ForkBotMemorySharing } from './ForkBotMemorySharing'
import { useForkBotsSettings, writeForkBotsSetting } from './use-fork-bots-settings'

export function ForkBotAgentSettings({ bot }: { bot: Bot }): React.JSX.Element | null {
  const t = useTranslate()
  const settings = useForkBotsSettings()
  if (bot.hostId !== LOCAL_EXECUTION_HOST_ID || !settings) {
    return null
  }
  return (
    <>
      <ForkBotMemorySharing bot={bot} settings={settings} />
      <SettingsInsetGroup
        title={t('fork.bots.agentSettings.title', 'Agents it starts')}
        foot={t(
          'fork.bots.agentSettings.foot',
          'Only you can change these; a bot cannot. Agents in a terminal get the rules once, when they start.'
        )}
      >
        <ForkSavedTextEditor
          className="px-3"
          label={t('fork.bots.agentSettings.rules', 'Agent rules')}
          description={t(
            'fork.bots.agentSettings.rulesDescription',
            'Every agent {{bot}} starts is given these with each message.',
            { bot: bot.name }
          )}
          placeholder={t(
            'fork.bots.agentSettings.rulesPlaceholder',
            'For example: run the tests before you report back.'
          )}
          maxLength={MAX_BOT_AGENT_RULES_LENGTH}
          saved={settings.botAgentRules[bot.id] ?? ''}
          save={(text) =>
            writeForkBotsSetting('bots.fork.setBotAgentRules', { botId: bot.id, text })
          }
        />
      </SettingsInsetGroup>
      <ForkBotSkillSwitches bot={bot} settings={settings} />
      <ForkBotPlugins bot={bot} settings={settings} />
    </>
  )
}
