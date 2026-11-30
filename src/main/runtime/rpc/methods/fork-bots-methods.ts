import { BotChatsOwn } from '../../../../shared/rpc-contract/bots-params'
import { runtimeBotChatTreeHost } from '../../../bots/bot-chat-tree-host'
import { readBotChatPanes } from '../../../fork-bots/bot-chat-panes'
import { defineMethod } from '../core'

/** Fork-owned bots methods. */
export const FORK_BOT_METHODS = [
  defineMethod({
    name: 'fork.bots.chatPanes',
    permission: 'workspace',
    params: BotChatsOwn,
    handler: async (params, { runtime }) => ({
      panes: runtime.bots.enabled()
        ? await readBotChatPanes(runtimeBotChatTreeHost(runtime), params.botIds)
        : {}
    })
  })
]
