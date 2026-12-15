import { composioUserOfBot } from '../../shared/composio/composio-apps'
import type { BotToolsHome } from '../bots/bot-tools-host'
import {
  waitForHostedProvider,
  type HostedSetupOutcome,
  type ProviderBrowserCheck
} from '../runtime/provider-browser-check'
import type { ComposioApi } from './composio-api'
import {
  composioHostedSlotAvailable,
  hostedComposioRelay,
  installComposioSession,
  sessionIdOf
} from './composio-bot-tool'
import { linkWithOwnerSetUp } from './composio-owner-auth-configs'

export async function runComposioHostedSetup(input: {
  botId: string
  app: string
  api: ComposioApi
  cli: () => Promise<BotToolsHome>
  effect: ProviderBrowserCheck
  currentProject: () => Promise<boolean>
}): Promise<HostedSetupOutcome> {
  const { botId, app, effect } = input
  const api = input.api.forHostedSetup({
    ...effect,
    beforeEffect: () => {
      effect.beforeEffect()
      effect.providerStarted?.()
    }
  })
  const userId = composioUserOfBot(botId)
  const cli = await input.cli()
  const relay = await hostedComposioRelay(cli.folder)
  if (!relay && !(await composioHostedSlotAvailable(cli.folder))) {
    return 'failed'
  }
  const checkCurrent = async () => {
    const active = await input.cli()
    if (active.folder !== cli.folder || !(await input.currentProject())) {
      throw new Error('The target bot or Composio project changed.')
    }
    if (relay) {
      const latest = await hostedComposioRelay(cli.folder)
      if (latest?.id !== relay.id || latest.url !== relay.url) {
        throw new Error('The target bot’s Composio relay changed.')
      }
    }
    effect.beforeEffect()
  }
  await checkCurrent()
  const session = relay
    ? { id: sessionIdOf(relay.url), mcpUrl: relay.url }
    : await api.createSession(userId)
  if (!session.id || sessionIdOf(session.mcpUrl) !== session.id) {
    return 'failed'
  }
  await checkCurrent()
  const link = await linkWithOwnerSetUp(api, session.id, app)
  const address = new URL(link.url)
  if (
    address.protocol !== 'https:' ||
    address.username ||
    address.password ||
    (address.hostname !== 'composio.dev' && !address.hostname.endsWith('.composio.dev'))
  ) {
    return 'failed'
  }
  await checkCurrent()
  await effect.open(address.href)
  const readConnection = async () => {
    if (!(await input.currentProject())) {
      return undefined
    }
    const connection = await input.api.connection(link.accountId, userId)
    return connection.app === app ? connection : undefined
  }
  effect.checkAtCutoff?.(async () => {
    const connection = await readConnection()
    return connection?.status === 'active'
      ? { connectionId: connection.id, credential: 'observed_persisted' }
      : undefined
  })
  return waitForHostedProvider(effect, async (observationOnly) => {
    const connection = await readConnection()
    if (!connection) {
      return 'failed'
    }
    if (connection.status === 'pending') {
      return undefined
    }
    if (connection.status === 'expired') {
      return 'expired'
    }
    if (connection.status !== 'active') {
      return 'declined'
    }
    effect.observeAccount?.({ connectionId: connection.id, credential: 'observed_persisted' })
    if (observationOnly) {
      return 'expired'
    }
    await checkCurrent()
    if (!relay) {
      await installComposioSession(cli, session.mcpUrl, checkCurrent)
    }
    return 'connected'
  })
}
