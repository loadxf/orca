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
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { botErrorMessage } from '../bots/bot-presentation'
import { startAndOpenBotChat } from '../bots/bot-session-open'

/** The bot's chats as its host lists them; null from a host too old to list them. */
async function readRowChatTree(bot: Bot): Promise<BotChatTreeRead | null> {
  try {
    return await callBotRpc<BotChatTreeRead>(bot, 'bots.chatTree', { botId: bot.id })
  } catch (error) {
    if (hasRuntimeRpcErrorCode(error, 'method_not_found')) {
      return null
    }
    throw error
  }
}

/** The session a bot's row opens, read fresh from its host: the chat its own list ranks newest, else
 *  its Home Chat, where a host too old to list its chats lands too. */
export async function botRowChatSessionId(bot: Bot): Promise<string> {
  const tree = await readRowChatTree(bot)
  return (tree && latestBotChatId(botOwnChatTree(tree).chats)) ?? (await openBotChat(bot))
}

/** Called once the bot's page is open, so that switch is not read as the user moving elsewhere. */
export function openBotRowChat(bot: Bot): void {
  startAndOpenBotChat(
    bot,
    () => botRowChatSessionId(bot),
    (error) => toast.error(botErrorMessage(error))
  )
}
