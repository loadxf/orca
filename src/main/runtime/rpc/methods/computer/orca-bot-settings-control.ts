import type { Bot } from '../../../../../shared/bot-types'
import {
  ORCA_BOT_SETTINGS_SELECT,
  ORCA_BOT_SETTINGS_SELECTED,
  OrcaBotSettingsControl,
  type OrcaBotSettingsSelectionReply,
  type OrcaBotSettingsState
} from '../../../../../shared/computer/orca-bot-settings-control'
import { assertTeamAllowsComputerUse } from '../../../../computer/computer-team-policy'
import { forkCallerOf } from '../../../../fork-bots/fork-caller'
import {
  assertWillyAuthorityCurrent,
  willyAuthority
} from '../../../../fork-assistant/willy-owner-authority'
import { getTrustedUIRendererWindow } from '../../../../ipc/ui'
import { getRuntimeDesktopSurface } from '../../../construction/runtime-desktop-surface'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../../core'
import { updateBot } from '../bot-update'

function localBotSettingsCaller(context: RpcContext, method: string) {
  const caller = forkCallerOf(context)
  if (caller.kind !== 'bot' || !willyAuthority(caller, method)) {
    throw new Error(
      'assistant_authority_required: an active local Willy request or task grant is required.'
    )
  }
  assertTeamAllowsComputerUse()
  context.runtime.bots.assertEnabled()
  return caller
}

function state(bot: Bot): OrcaBotSettingsState {
  return { id: bot.id, name: bot.name, paused: bot.paused, version: bot.updatedAt }
}

function assertTarget(bot: Bot | undefined, version: number): asserts bot is Bot {
  if (bot?.hostId !== 'local' || bot.updatedAt !== version) {
    throw new InvalidArgumentError('The bot is gone or its settings changed. List bots again.')
  }
}

export const ORCA_BOT_SETTINGS_METHODS = [
  defineMethod({
    name: 'computer.orcaBots',
    permission: 'desktop-control',
    params: null,
    handler: (_params, context) => {
      localBotSettingsCaller(context, 'computer.orcaBots')
      return {
        bots: context.runtime.bots
          .list()
          .filter((bot) => bot.hostId === 'local')
          .map(state)
      }
    }
  }),
  defineMethod({
    name: 'computer.orcaBot',
    permission: 'desktop-control',
    params: OrcaBotSettingsControl,
    handler: async ({ action, botId, version }, context) => {
      const caller = localBotSettingsCaller(context, 'computer.orcaBot')
      const { runtime } = context
      const actor = runtime.bots.list().find(({ id }) => id === caller.botId)
      const target = runtime.bots.list().find(({ id }) => id === botId)
      assertTarget(target, version)
      const window = getTrustedUIRendererWindow()
      if (!window || !actor) {
        throw new Error('runtime_unavailable: no local Orca window can select the bot.')
      }
      const selected =
        await getRuntimeDesktopSurface().requestRenderer<OrcaBotSettingsSelectionReply>(window.id, {
          channel: ORCA_BOT_SETTINGS_SELECT,
          replyChannel: ORCA_BOT_SETTINGS_SELECTED,
          payload: { botId, actor: { id: actor.id, name: actor.name } },
          timeoutMs: 5_000,
          timeoutMessage: 'Orca did not select the bot settings page.',
          mainFrameOnly: true
        })
      assertWillyAuthorityCurrent(caller)
      if (selected.selectedBotId !== botId) {
        throw new InvalidArgumentError('Orca could not select that bot settings page.')
      }
      if (action === 'open') {
        const current = runtime.bots.list().find(({ id }) => id === botId)
        assertTarget(current, version)
        return { selected: true, bot: state(current) }
      }
      const { bot } = await updateBot(
        { botId, updates: { paused: action === 'pause' } },
        context,
        (current) => assertTarget(current, version)
      )
      return { selected: true, bot: state(bot) }
    }
  })
]
