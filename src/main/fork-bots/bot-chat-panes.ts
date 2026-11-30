// `bots.fork.chatPanes`: every chat and its pane for each bot on the host, so a folded bot row or a
// project header can count unread chats from the window's read state without reading chat trees.
import { buildBotChatBase, readBotChatInputs } from '../bots/bot-chat-tree-base'
import type { BotChatTreeHost } from '../bots/bot-chat-tree-host'
import type { BotChatPane } from '../../shared/fork-bots/bot-chat-project-types'

export async function readBotChatPanes(
  host: BotChatTreeHost,
  botIds?: readonly string[]
): Promise<Record<string, BotChatPane[]>> {
  const store = await host.sessionRecords()
  if (!store) {
    return {}
  }
  const named = botIds ? new Set(botIds) : null
  const byBot: Record<string, BotChatPane[]> = {}
  for (const bot of host.bots()) {
    if (named && !named.has(bot.id)) {
      continue
    }
    const inputs = readBotChatInputs(host, bot)
    const build = host.index
      ? host.index.base(bot, inputs)
      : buildBotChatBase(
          { db: host.db(), backgroundRuns: host.backgroundRuns },
          store,
          inputs,
          store.listRecords()
        )
    // A chat nobody wrote in has no turn to be unread, and the list drops it once its tab closes.
    byBot[bot.id] = [...build.chats.values()].flatMap((chat) =>
      chat.empty ? [] : [{ chatId: chat.chatId, paneKey: chat.paneKey }]
    )
  }
  return byBot
}
