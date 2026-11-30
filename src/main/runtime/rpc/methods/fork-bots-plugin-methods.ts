import {
  ForkSetBotClaudePlugin,
  ForkSetBotCodexPlugins
} from '../../../../shared/fork-bots/fork-bots-settings-params'
import type { ForkClaudePlugin } from '../../../../shared/fork-bots/fork-bots-settings-types'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  listClaudePlugins,
  setBotClaudePlugin,
  setBotCodexPlugins
} from '../../../fork-bots/fork-bot-plugins'
import { defineMethod } from '../core'
import { forkSettingsOf } from './fork-bots-settings-methods'

/** Plugin switches per bot (plan 5.5): the plugins to choose from, and the owner's choices. */
export const FORK_BOTS_PLUGIN_METHODS = [
  defineMethod({
    name: 'bots.fork.claudePlugins',
    permission: 'workspace',
    params: null,
    handler: async (): Promise<{ plugins: ForkClaudePlugin[] }> => ({
      plugins: await listClaudePlugins()
    })
  }),
  defineMethod({
    name: 'bots.fork.setBotClaudePlugin',
    permission: 'settings-write',
    params: ForkSetBotClaudePlugin,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotClaudePlugin(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setBotCodexPlugins',
    permission: 'settings-write',
    params: ForkSetBotCodexPlugins,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotCodexPlugins(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  })
]
