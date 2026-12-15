import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalNonNegativeIntegerFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import {
  OrcaBotSettingsControl,
  type OrcaBotSettingsState
} from '../../shared/computer/orca-bot-settings-control'

export const ORCA_BOT_SETTINGS_HANDLERS: Record<string, CommandHandler> = {
  'computer orca-bots': async ({ client, json }) => {
    const result = await client.call<{ bots: OrcaBotSettingsState[] }>('computer.orcaBots')
    printResult(result, json, ({ bots }) =>
      bots.length === 0
        ? 'No local bots.'
        : bots
            .map(
              (bot) => `${bot.name}\t${bot.id}\t${bot.version}\t${bot.paused ? 'paused' : 'active'}`
            )
            .join('\n')
    )
  },
  'computer orca-bot': async ({ client, flags, json }) => {
    const params = OrcaBotSettingsControl.parse({
      action: getRequiredStringFlag(flags, 'action'),
      botId: getRequiredStringFlag(flags, 'bot-id'),
      version: getOptionalNonNegativeIntegerFlag(flags, 'version')
    })
    const result = await client.call<{ selected: true; bot: OrcaBotSettingsState }>(
      'computer.orcaBot',
      params
    )
    printResult(
      result,
      json,
      ({ bot }) => `${bot.name} selected in Orca. Status is ${bot.paused ? 'paused' : 'active'}.`
    )
  }
}
