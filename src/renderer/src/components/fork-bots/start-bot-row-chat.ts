// Clicking a bot's sidebar row starts a new ordinary chat with it, as the Chats panel's New chat does;
// the assistant's too, never its Home Chat (the owner's rule: every bot row opens a blank chat).
import { toast } from 'sonner'
import { startBotSession } from '@/lib/bot-catalog'
import type { Bot } from '../../../../shared/bot-types'
import { botErrorMessage } from '../bots/bot-presentation'
import { startAndOpenBotChat } from '../bots/bot-session-open'

/** Called once the bot's page is open, so that switch is not read as the user moving elsewhere. */
export function startBotRowChat(bot: Bot): void {
  startAndOpenBotChat(
    bot,
    () => startBotSession(bot, { agent: bot.agent }),
    (error) => toast.error(botErrorMessage(error))
  )
}
