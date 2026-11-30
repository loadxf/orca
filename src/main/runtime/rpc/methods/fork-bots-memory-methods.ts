import {
  ForkSetBotMemoryAgents,
  ForkSetBotMemorySharing
} from '../../../../shared/fork-bots/fork-bots-settings-params'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { setBotMemoryAgents, setBotMemorySharing } from '../../../fork-bots/fork-memory-sharing'
import { defineMethod } from '../core'
import { forkSettingsOf } from './fork-bots-settings-methods'

/** Memory sharing per bot (plan 9.1, 9.2), changed only by the owner (decision 12). */
export const FORK_BOTS_MEMORY_METHODS = [
  defineMethod({
    name: 'bots.fork.setBotMemorySharing',
    permission: 'settings-write',
    params: ForkSetBotMemorySharing,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotMemorySharing(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setBotMemoryAgents',
    permission: 'settings-write',
    params: ForkSetBotMemoryAgents,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotMemoryAgents(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  })
]
