import { ForkFileChat } from '../../../../shared/fork-bots/fork-file-chat-types'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { fileCallerChat } from '../../../fork-bots/fork-file-chat'
import { defineMethod } from '../core'
import { forkSettingsOf } from './fork-bots-settings-methods'

/** A bot's chat filing itself under a project (plan 6.3); gated, so only a proven chat runs it. */
export const FORK_BOTS_FILE_METHODS = [
  defineMethod({
    name: 'bots.fork.fileChat',
    permission: 'workspace',
    params: ForkFileChat,
    handler: async (params, context) => {
      context.runtime.bots.assertEnabled()
      const { store, catalog } = forkSettingsOf(context.runtime)
      return fileCallerChat(
        { runtime: context.runtime, store, catalog },
        forkCallerOf(context),
        params.project
      )
    }
  })
]
