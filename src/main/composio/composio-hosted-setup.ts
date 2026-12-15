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
  const api = input.api.forHostedSetup(effect)
  const userId = composioUserOfBot(botId)
  const cli = await input.cli()
  if (
    !(await composioHostedSlotAvailable(cli.folder)) ||
    (await api.connections(userId)).length > 0
  ) {
    return 'failed'
  }
  const session = await api.createSession(userId)
  if (sessionIdOf(session.mcpUrl) !== session.id) {
    return 'failed'
  }
  const link = await linkWithOwnerSetUp(api, session.id, app)
  const address = new URL(link.url)
  if (address.hostname !== 'composio.dev' && !address.hostname.endsWith('.composio.dev')) {
    return 'failed'
  }
  const checkCurrent = async () => {
    const active = await input.cli()
    if (active.folder !== cli.folder || !(await input.currentProject())) {
      throw new Error('The target bot or Composio project changed.')
    }
    effect.beforeEffect()
  }
  await checkCurrent()
  await effect.open(address.href)
  return waitForHostedProvider(effect, async () => {
    await checkCurrent()
    const connection = await api.connection(link.accountId, userId)
    if (connection.app !== app) {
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
    const accounts = await api.connections(userId)
    if (accounts.length !== 1 || accounts[0]?.id !== link.accountId) {
      return 'failed'
    }
    await installComposioSession(cli, session.mcpUrl, checkCurrent)
    return 'connected'
  })
}
