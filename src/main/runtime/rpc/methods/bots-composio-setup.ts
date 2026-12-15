import type { Bot } from '../../../../shared/bot-types'
import { composioAppName } from '../../../../shared/composio/composio-curated-apps'
import {
  ComposioSetupCard,
  ComposioStartSetup
} from '../../../../shared/rpc-contract/bots-composio-params'
import type { ComposioBots } from '../../../composio/composio-bots'
import type { ComposioSetup } from '../../../composio/composio-setup'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'
import { ownerOnly } from './bots-caller-gates'
import { startVerifiedHostedSetup } from './verified-hosted-setup'

export function composioSetupMethods(deps: {
  bots: (ctx: RpcContext, botId?: string) => ComposioBots
  setup: (ctx: RpcContext) => ComposioSetup
  resolveBot: (params: { botId?: string; callerSessionId?: string }, ctx: RpcContext) => Bot
}) {
  return [
    defineMethod({
      name: 'bots.composio.startSetup',
      permission: 'workspace',
      params: ComposioStartSetup,
      handler: async (params, ctx) => {
        if (params.ownerBrowser) {
          return startVerifiedHostedSetup(ctx, 'bots.composio.startSetup', params, (effect) =>
            deps.bots(ctx, params.botId).hostedSetup(params.botId, params.app.slug, effect)
          )
        }
        ownerOnly(ctx, 'Your owner starts Composio setup from Orca.')
        deps.bots(ctx, params.botId)
        await deps.setup(ctx).start(params.botId, params.from, params.app)
        return { started: true }
      }
    }),
    defineMethod({
      name: 'bots.composio.setup',
      permission: 'workspace',
      params: ComposioSetupCard,
      handler: async (params, ctx) => {
        const { botId, app } = params
        if (params.ownerBrowser) {
          if (!botId || !app) {
            throw new InvalidArgumentError('Name the bot and app for this hosted setup.')
          }
          return startVerifiedHostedSetup(ctx, 'bots.composio.setup', params, (effect) =>
            deps.bots(ctx, botId).hostedSetup(botId, app, effect)
          )
        }
        const bot = deps.resolveBot(params, ctx)
        deps.bots(ctx)
        const { card, message } = await deps
          .setup(ctx)
          .card(bot.id, app ? { slug: app, name: params.name ?? composioAppName(app) } : undefined)
        return { card: card?.card ?? null, message }
      }
    })
  ] as const
}
