import { BotChatsOwn } from '../../../../shared/rpc-contract/bots-params'
import { runtimeBotChatTreeHost } from '../../../bots/bot-chat-tree-host'
import { readBotChatPanes } from '../../../fork-bots/bot-chat-panes'
import { defineMethod } from '../core'
import { FORK_BOTS_FILE_METHODS } from './fork-bots-file-methods'
import { FORK_BOTS_SETTINGS_METHODS } from './fork-bots-settings-methods'
import { FORK_BOTS_PLUGIN_METHODS } from './fork-bots-plugin-methods'
import { forkReadableBotIds } from './fork-bots-read-access'
import { FORK_BOTS_MEMORY_METHODS } from './fork-bots-memory-methods'
import { FORK_BOTS_CONTINUE_METHODS } from './fork-bots-continue-methods'
import { FORK_ASSISTANT_PROPOSE_METHODS } from './fork-assistant-propose-methods'
import { FORK_ASSISTANT_SETTINGS_METHODS } from './fork-assistant-settings-methods'

/** Fork-owned bots methods. */
export const FORK_BOT_METHODS = [
  defineMethod({
    name: 'bots.fork.chatPanes',
    permission: 'workspace',
    params: BotChatsOwn,
    handler: async (params, context) => ({
      panes: context.runtime.bots.enabled()
        ? await readBotChatPanes(
            runtimeBotChatTreeHost(context.runtime),
            forkReadableBotIds(context, params.botIds)
          )
        : {}
    })
  }),
  ...FORK_BOTS_SETTINGS_METHODS,
  ...FORK_BOTS_FILE_METHODS,
  ...FORK_BOTS_PLUGIN_METHODS,
  ...FORK_BOTS_MEMORY_METHODS,
  ...FORK_BOTS_CONTINUE_METHODS,
  ...FORK_ASSISTANT_PROPOSE_METHODS,
  ...FORK_ASSISTANT_SETTINGS_METHODS
]
