// `fork.bots.chatPanes`: every chat's pane for each bot on the host, so a folded bot row can count its
// unread chats from the window's read state without reading its chats tree.
import { buildBotChatBase, readBotChatInputs } from '../bots/bot-chat-tree-base'
import type { BotChatTreeHost } from '../bots/bot-chat-tree-host'

export async function readBotChatPanes(
  host: BotChatTreeHost,
  botIds?: readonly string[]
): Promise<Record<string, string[]>> {
  const store = await host.sessionRecords()
  if (!store) {
    return {}
  }
  const named = botIds ? new Set(botIds) : null
  const byBot: Record<string, string[]> = {}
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
    byBot[bot.id] = [...build.chats.values()].map((chat) => chat.paneKey)
  }
  return byBot
}
