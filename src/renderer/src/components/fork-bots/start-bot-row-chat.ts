// Clicking a bot's sidebar row starts a new ordinary chat with it, as the Chats panel's New chat does;
// the assistant's opens its ongoing chat (plan 3.2).
import { toast } from 'sonner'
import { openBotChat, startBotSession } from '@/lib/bot-catalog'
import type { Bot } from '../../../../shared/bot-types'
import { botErrorMessage } from '../bots/bot-presentation'
import { startAndOpenBotChat } from '../bots/bot-session-open'
import { currentForkBotsSettings } from './use-fork-bots-settings'

/** Called once the bot's page is open, so that switch is not read as the user moving elsewhere. */
export function startBotRowChat(bot: Bot): void {
  const ongoing = currentForkBotsSettings()?.assistantBotId === bot.id
  startAndOpenBotChat(
    bot,
    () => (ongoing ? openBotChat(bot) : startBotSession(bot, { agent: bot.agent })),
    (error) => toast.error(botErrorMessage(error))
  )
}
