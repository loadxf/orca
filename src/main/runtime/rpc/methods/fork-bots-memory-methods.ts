import {
  ForkReadBotMemory,
  ForkSetBotMemoryAgents,
  ForkSetBotMemorySharing,
  ForkSetProjectMemorySharing
} from '../../../../shared/fork-bots/fork-bots-settings-params'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  setBotMemoryAgents,
  setBotMemorySharing,
  setProjectMemorySharing
} from '../../../fork-bots/fork-memory-sharing'
import { join } from 'node:path'
import { botHomeFolder, localBotHomeFilesystem } from '../../../bots/bot-home'
import { sharedMemoryNote } from '../../../fork-bots/fork-shared-memory'
import { defineMethod, InvalidArgumentError } from '../core'
import { assertForkReadsBot, forkReadsBot } from './fork-bots-read-access'
import { ForkSearchMemory } from '../../../../shared/fork-assistant/assistant-propose-params'
import { searchBotMemory } from '../../../fork-assistant/assistant-memory-search'
import { forkSettingsOf } from './fork-bots-settings-methods'
import { isAssistantBot } from '../../../fork-assistant/assistant-mark'

/** Memory sharing per bot (plan 9.1, 9.2), changed only by the owner (decision 12). */
export const FORK_BOTS_MEMORY_METHODS = [
  // `orca bot memory read --bot <name>`: another bot's memory as it is shared with the caller (9.4).
  defineMethod({
    name: 'bots.memory.read',
    permission: 'workspace',
    params: ForkReadBotMemory,
    handler: async (params, context) => {
      context.runtime.bots.assertEnabled()
      const bot = context.runtime.bots.list().find((entry) => entry.id === params.botId)
      if (!bot) {
        throw new InvalidArgumentError('bot_not_found')
      }
      assertForkReadsBot(context, bot.id)
      const memory = await localBotHomeFilesystem.readText(join(botHomeFolder(bot), 'MEMORY.md'))
      return { note: sharedMemoryNote(bot.name, memory) }
    }
  }),
  // `orca bot memory search`: plan 9.3 (A52), only the bots the caller may read.
  defineMethod({
    name: 'bots.fork.searchMemory',
    permission: 'workspace',
    params: ForkSearchMemory,
    handler: async (params, context) => {
      context.runtime.bots.assertEnabled()
      const reads = forkReadsBot(context)
      const caller = forkCallerOf(context)
      // The owner, the assistant (A36) and each bot itself read it whole; others as it is shared.
      const whole = (botId: string) =>
        caller.kind === 'owner' ||
        (caller.kind === 'bot' && (caller.botId === botId || isAssistantBot(caller.botId)))
      const bots = context.runtime.bots
        .list()
        .filter((bot) => reads(bot.id))
        .map((bot) => ({ ...bot, whole: whole(bot.id) }))
      return {
        hits: await searchBotMemory(bots, botHomeFolder, params.query, localBotHomeFilesystem)
      }
    }
  }),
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
  }),
  defineMethod({
    name: 'bots.fork.setProjectMemorySharing',
    permission: 'settings-write',
    params: ForkSetProjectMemorySharing,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setProjectMemorySharing(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  })
]
