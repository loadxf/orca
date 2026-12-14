// Clicking a bot's row opens its most recently active chat, else its Home Chat; New chat in its menus
// still starts a blank one (the owner's rule since 2026-12-14).
import { toast } from 'sonner'
import { callBotRpc } from '@/lib/bot-hosts'
import { openBotChat } from '@/lib/bot-catalog'
import type { Bot } from '../../../../shared/bot-types'
import {
  botOwnChatTree,
  latestBotChatId,
  type BotChatTreeRead
} from '../../../../shared/bots/bot-chat-tree'
import { botErrorMessage } from '../bots/bot-presentation'
import { startAndOpenBotChat } from '../bots/bot-session-open'

/** The session a bot's row opens, read fresh from its host: the chat its own list ranks newest. */
export async function botRowChatSessionId(bot: Bot): Promise<string> {
  const tree = await callBotRpc<BotChatTreeRead>(bot, 'bots.chatTree', { botId: bot.id })
  return latestBotChatId(botOwnChatTree(tree).chats) ?? (await openBotChat(bot))
}

/** Called once the bot's page is open, so that switch is not read as the user moving elsewhere. */
export function openBotRowChat(bot: Bot): void {
  startAndOpenBotChat(
    bot,
    () => botRowChatSessionId(bot),
    (error) => toast.error(botErrorMessage(error))
  )
}
