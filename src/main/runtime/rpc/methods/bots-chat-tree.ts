import {
  BotChatSearch,
  BotChatsOwn,
  BotChatTreeRead
} from '../../../../shared/rpc-contract/bots-params'
import { readSharedBotChatTree, runtimeBotChatTreeHost } from '../../../bots/bot-chat-tree-host'
import { readBotOwnChatPanes } from '../../../bots/bot-own-chat-panes'
import { runtimeBotChatSearchHost, searchBotChats } from '../../../bots/bot-chat-search-host'
import { defineMethod } from '../core'
import { assertForkReadsBot, forkReadableBotIds } from './fork-bots-read-access'

export const BOT_CHAT_TREE_METHODS = [
  defineMethod({
    name: 'bots.chatTree',
    permission: 'workspace',
    params: BotChatTreeRead,
    handler: async (params, context) => {
      context.runtime.bots.assertEnabled()
      assertForkReadsBot(context, params.botId)
      return readSharedBotChatTree(context.runtime, params)
    }
  }),
  // Each bot's own side chats, pane and title, so its row's line says what any of them is doing.
  defineMethod({
    name: 'bots.chats.own',
    permission: 'workspace',
    params: BotChatsOwn,
    handler: async (params, context) => ({
      chats: context.runtime.bots.enabled()
        ? await readBotOwnChatPanes(
            runtimeBotChatTreeHost(context.runtime),
            forkReadableBotIds(context, params.botIds)
          )
        : []
    })
  }),
  defineMethod({
    name: 'bots.chats.search',
    permission: 'workspace',
    params: BotChatSearch,
    handler: (params, context) => {
      context.runtime.bots.assertEnabled()
      assertForkReadsBot(context, params.botId)
      return searchBotChats(runtimeBotChatSearchHost(context.runtime), params)
    }
  })
]
