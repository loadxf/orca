import { BotChat } from '../../../../shared/rpc-contract/bots-params'
import { readBotSoulView } from '../../../bots/bot-approved-soul'
import { defineMethod, InvalidArgumentError } from '../core'
import { ownerOnly } from './bots-caller-gates'

export const BOT_SOUL_STATUS_METHOD = defineMethod({
  name: 'bots.soul.status',
  permission: 'workspace',
  params: BotChat,
  handler: ({ botId }, context) => {
    if (
      context.plugin ||
      !['desktop', 'paired-device'].some((kind) => kind === context.caller?.kind)
    ) {
      throw new InvalidArgumentError('Open the bot’s SOUL from an authenticated owner window.')
    }
    ownerOnly(context, 'Open the bot’s SOUL from an authenticated owner window.')
    const bot = context.runtime.bots.list().find(({ id }) => id === botId)
    if (!bot) {
      throw new InvalidArgumentError('bot_not_found')
    }
    return readBotSoulView(bot)
  }
})
