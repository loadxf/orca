// `bots.composio.*`: a bot's Composio apps. Orca reads the app list and the bot's sign-ins with the
// owner's key on the bot's host; the key itself is set only from the owner's Orca.
import { randomUUID } from 'node:crypto'
import { composioSetupCardBody } from '../../../../shared/composio/composio-setup-card'
import {
  ComposioApp,
  ComposioApps,
  ComposioBot,
  ComposioConnect,
  ComposioDisconnect,
  ComposioRemoveKey,
  ComposioSetKey
} from '../../../../shared/rpc-contract/bots-composio-params'
import { botOfCaller } from '../../../bots/bot-of-caller'
import { runtimeBotChats } from '../../../bots/bot-chat-session'
import { noteInChat, writeInChat } from '../../../bots/bot-chat-status-line'
import { LOOK_AROUND_REFUSAL } from '../../../bots/bot-look-around-policy'
import { ComposioBots } from '../../../composio/composio-bots'
import {
  clearComposioKey,
  readComposioKey,
  saveComposioKey
} from '../../../composio/composio-key-store'
import { ComposioSetup } from '../../../composio/composio-setup'
import { ComposioEvents } from '../../../composio/composio-events'
import { createComposioIngress } from './bots-composio-ingress'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'
import { ownerBusinessOnly, ownerOnly } from './bots-caller-gates'
import {
  assertWillyBusinessEffectCurrent,
  currentWillyBusinessEffect
} from '../../../fork-assistant/willy-effect-context'
import { botToolsHome } from './bots-tools'
import { startVerifiedHostedSetup } from './verified-hosted-setup'
import { composioSetupMethods } from './bots-composio-setup'
import {
  composioAddMethod,
  composioDeclineKeyMethod,
  finishComposioCredential
} from './composio-tool-credential-requests'

const instances = new WeakMap<
  OrcaRuntimeService,
  { bots: ComposioBots; setup: ComposioSetup; events: ComposioEvents }
>()

export function webhooksOf(runtime: OrcaRuntimeService) {
  const service = runtime.getWebhooks()
  if (!service) {
    throw new InvalidArgumentError('Webhooks aren’t available on this computer.')
  }
  return service
}

/** This runtime's Composio pieces, made on first use. */
export function instanceOf(runtime: OrcaRuntimeService) {
  let instance = instances.get(runtime)
  if (!instance) {
    const bots: ComposioBots = new ComposioBots({
      keys: { read: readComposioKey, save: saveComposioKey, clear: clearComposioKey },
      cliOf: async (botId) => botToolsHome(runtime, botOf(runtime, botId)),
      botIds: () => runtime.bots.list().map((bot) => bot.id),
      botExists: (botId) => runtime.bots.list().some((bot) => bot.id === botId),
      nameOf: (botId) => runtime.bots.list().find((bot) => bot.id === botId)?.name ?? botId,
      onChange: () => runtime.notifyBotsChanged({ kinds: ['settings'] }),
      onProjectRekeyed: (from, to) => events.rekeyed(from, to),
      onConnectEnded: (botId, app, connection, card) => {
        if (card) {
          void setup
            .connectEnded(botId, { slug: app, name: card.name }, connection, card.reason)
            .catch((error: unknown) => console.warn('[composio] setup card update failed', error))
        }
      }
    })
    const setup = new ComposioSetup(bots, {
      botName: (botId) => botOf(runtime, botId).name,
      tellBot: (botId, line) => runtimeBotChats(runtime).sendToChat(botId, line, 'card-answer'),
      chatOf: (botId) => botOf(runtime, botId).chatSessionId ?? undefined,
      write: (sessionId, item) =>
        typeof item === 'string'
          ? noteInChat(sessionId, item)
          : writeInChat(sessionId, composioSetupCardBody(item), 'composio-setup')
    })
    const events = new ComposioEvents(bots, {
      botOf: (hookId) => {
        try {
          return webhooksOf(runtime).automationOf(hookId).bot?.botId ?? null
        } catch {
          return null
        }
      },
      // Status runs on every bots change, so it reads the address without revealing the key.
      base: async (hookId) => (await webhooksOf(runtime).card(hookId)).url,
      url: async (hookId) => (await webhooksOf(runtime).reveal(hookId)).url,
      setSecret: async (hookId, secret) => {
        await webhooksOf(runtime).setSecret({
          hookId,
          operationId: randomUUID(),
          adapter: 'standard',
          secret
        })
      },
      createIngress: (botId) => createComposioIngress(runtime, botOf(runtime, botId)),
      automations: () => webhooksOf(runtime).automations(),
      deleteAutomation: async (id) => {
        await runtime.deleteAutomation(id)
      }
    })
    instance = { bots, setup, events }
    instances.set(runtime, instance)
    // Bots deleted while the key was unusable, from an earlier run.
    void bots.drainCleanup()
  }
  return instance
}

/** This runtime's Composio apps, made on first use. */
export function composioBotsOf(runtime: OrcaRuntimeService): ComposioBots {
  return instanceOf(runtime).bots
}

function botOf(runtime: OrcaRuntimeService, botId: string) {
  const bot = runtime.bots.list().find((entry) => entry.id === botId)
  if (!bot) {
    throw new InvalidArgumentError('bot_not_found')
  }
  return bot
}

export function composio(context: RpcContext, botId?: string): ComposioBots {
  context.runtime.bots.assertEnabled()
  if (botId) {
    botOf(context.runtime, botId)
  }
  return composioBotsOf(context.runtime)
}

/** The bot a setup card is for: the chat the command ran from, or the bot named. */
export function setupBot(
  params: { callerSessionId?: string; botId?: string },
  context: RpcContext
) {
  const { runtime } = context
  runtime.bots.assertEnabled()
  const bot = botOfCaller(runtime, params.callerSessionId, context.pairedDeviceId)
  if (bot) {
    if (params.callerSessionId && runtime.lookAround.botOfLook(params.callerSessionId)) {
      throw new InvalidArgumentError(LOOK_AROUND_REFUSAL)
    }
    return bot
  }
  if (!params.botId) {
    throw new InvalidArgumentError("Run this from a bot's chat, or name the bot.")
  }
  return botOf(runtime, params.botId)
}

export const BOT_COMPOSIO_METHODS = [
  defineMethod({
    name: 'bots.composio.status',
    permission: 'workspace',
    params: ComposioBot,
    handler: async ({ botId }, context) => ({
      ...(await composio(context, botId).status(botId)),
      credentialPromptId: instanceOf(context.runtime).setup.credentialPrompt(botId)
    })
  }),
  defineMethod({
    name: 'bots.composio.setKey',
    permission: 'workspace',
    params: ComposioSetKey,
    handler: async ({ key, botId, app, promptId }, context) => {
      // The key goes from the owner's dialog to this host; a bot never handles it.
      ownerOnly(context, 'Your owner adds the Composio key in Orca.')
      const bots = composio(context, botId)
      const { events, setup } = instanceOf(context.runtime)
      // In the events lane, so no events setup or upkeep is part way through on the old key.
      await events.exclusive(() => {
        if (promptId && (!botId || setup.credentialPrompt(botId) !== promptId)) {
          throw new Error('The Composio credential prompt changed.')
        }
        return bots.setKey(key)
      })
      if (botId) {
        if (!promptId || setup.credentialPrompt(botId) === promptId) {
          await finishComposioCredential(context, botId, bots, promptId)
          if (!promptId || setup.credentialPrompt(botId) === promptId) {
            await setup.keyAdded(botId, app)
          }
        }
      }
      return { key: await composioBotsOf(context.runtime).keyState() }
    }
  }),
  defineMethod({
    name: 'bots.composio.key',
    permission: 'workspace',
    params: null,
    handler: async (_params, context) => ({
      ...(await composio(context).key()),
      project: await composio(context).project(),
      events: await instanceOf(context.runtime).events.eventsPlace()
    })
  }),
  defineMethod({
    name: 'bots.composio.removeKey',
    permission: 'workspace',
    params: ComposioRemoveKey,
    handler: async (params, context) => {
      ownerBusinessOnly(
        context,
        'bots.composio.removeKey',
        'Your owner removes the Composio key in Orca.'
      )
      const bots = composio(context)
      const { events } = instanceOf(context.runtime)
      await events.exclusive(async () => {
        const current = await bots.project()
        if (params?.project !== undefined && params.project !== current) {
          throw new Error('The selected Composio project changed.')
        }
        assertWillyBusinessEffectCurrent()
        if (params?.alsoEvents) {
          // While the key still works.
          await events.turnOffNow(context.runtime.bots.list().map((bot) => bot.id))
        }
        await bots.removeKey(currentWillyBusinessEffect())
      })
      return { key: await composioBotsOf(context.runtime).keyState() }
    }
  }),
  defineMethod({
    name: 'bots.composio.checkLimit',
    permission: 'workspace',
    params: null,
    handler: async (_params, context) => {
      await composio(context).checkLimit()
      return { limited: false }
    }
  }),
  defineMethod({
    name: 'bots.composio.apps',
    permission: 'workspace',
    params: ComposioApps,
    handler: ({ botId, search, cursor }, context) =>
      composio(context, botId).apps({ search, cursor })
  }),
  defineMethod({
    name: 'bots.composio.app',
    permission: 'workspace',
    params: ComposioApp,
    handler: ({ botId, app }, context) => composio(context, botId).app(app)
  }),
  defineMethod({
    name: 'bots.composio.connections',
    permission: 'workspace',
    params: ComposioBot,
    handler: ({ botId }, context) => composio(context, botId).connections(botId)
  }),
  defineMethod({
    name: 'bots.composio.connect',
    permission: 'workspace',
    params: ComposioConnect,
    handler: (params, context) =>
      params.ownerBrowser
        ? startVerifiedHostedSetup(context, 'bots.composio.connect', params, (effect) =>
            composio(context, params.botId).hostedSetup(params.botId, params.app, effect)
          )
        : composio(context, params.botId).connect(params.botId, params.app, params.card ?? null)
  }),
  defineMethod({
    name: 'bots.composio.cancelConnect',
    permission: 'workspace',
    params: ComposioApp,
    handler: ({ botId, app }, context) => {
      composio(context, botId).cancelConnect(botId, app)
      return { cancelled: app }
    }
  }),
  defineMethod({
    name: 'bots.composio.disconnect',
    permission: 'workspace',
    params: ComposioDisconnect,
    handler: async ({ botId, accountId }, context) => {
      await composio(context, botId).disconnect(botId, accountId)
      return { disconnected: accountId }
    }
  }),
  composioAddMethod(composio, (context) => instanceOf(context.runtime).setup),
  defineMethod({
    name: 'bots.composio.remove',
    permission: 'workspace',
    params: ComposioBot,
    handler: async ({ botId }, context) => {
      await composio(context, botId).removeFromBot(botId)
      return { removed: true }
    }
  }),
  ...composioSetupMethods({
    bots: composio,
    setup: (ctx) => instanceOf(ctx.runtime).setup,
    resolveBot: setupBot
  }),
  composioDeclineKeyMethod(composio, (context) => instanceOf(context.runtime).setup)
]
