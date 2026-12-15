import type { BotSlackLink } from '../../../../shared/bot-types'
import type { BotSlackResult } from '../../../../shared/connector-bot-slack-contract'
import { withBotsCloudClient } from '../../../connector-cloud/bots-cloud-client'
import type { RpcContext } from '../core'
import { startVerifiedHostedSetup } from './verified-hosted-setup'
import { waitForHostedProvider } from '../../provider-browser-check'

export function startHostedSlackSetup(
  context: RpcContext,
  params: { botId: string; teamId: string; ownerBrowser?: true },
  record: (link: BotSlackLink, beforeWrite: () => void) => Promise<BotSlackResult<undefined>>
) {
  return startVerifiedHostedSetup(context, 'bots.slack.setUpApp', params, async (effect) => {
    const { botId, teamId } = params
    context.runtime.bots.assertEnabled()
    const cloud = context.runtime.getConnectorCloud()
    const account = cloud?.signedInAccount()
    if (!cloud || !account) {
      return 'failed'
    }
    const beforeEffect = () => {
      effect.beforeEffect()
      if (
        cloud.signedInAccount() !== account ||
        !context.runtime.bots.list().some((bot) => bot.id === botId)
      ) {
        throw new Error('The Slack setup account or bot changed.')
      }
    }
    beforeEffect()
    const prepared = await cloud.withConnection(() =>
      withBotsCloudClient(cloud, async (client) => {
        const existing = await client.slackState(botId, teamId)
        if (
          !existing.ok ||
          (existing.value.state !== 'not_created' && existing.value.state !== 'created')
        ) {
          return { ok: false as const, error: 'slack_setup_unavailable' }
        }
        return client.setUpSlackApp(botId, teamId, {
          beforeSend: () => {
            beforeEffect()
            effect.providerStarted?.()
          },
          signal: effect.signal
        })
      })
    )
    if (!prepared.ok) {
      return 'failed'
    }
    const { appId, authorizeUrl } = prepared.value
    const address = new URL(authorizeUrl)
    if (address.origin !== 'https://slack.com' || address.username || address.password) {
      return 'failed'
    }
    beforeEffect()
    await effect.open(address.href)
    const readState = () => withBotsCloudClient(cloud, (client) => client.slackState(botId, teamId))
    effect.checkAtCutoff?.(async () => {
      if (cloud.signedInAccount() !== account) {
        return undefined
      }
      const status = await readState()
      if (
        !status.ok ||
        status.value.state !== 'installed' ||
        status.value.teamId !== teamId ||
        status.value.appId !== appId
      ) {
        return undefined
      }
      return {
        actual: status.value.installerUserId || undefined,
        connectionId: appId,
        credential: 'observed_persisted'
      }
    })
    return waitForHostedProvider(effect, async (observationOnly) => {
      if (cloud.signedInAccount() !== account) {
        return 'failed'
      }
      const status = await readState()
      if (!status.ok || !('appId' in status.value)) {
        return 'failed'
      }
      if (status.value.teamId !== teamId || status.value.appId !== appId) {
        return 'failed'
      }
      if (status.value.state === 'created') {
        if (status.value.oauthFailure) {
          return 'declined'
        }
        if (prepared.value.expiresAt && Date.now() >= prepared.value.expiresAt) {
          return 'expired'
        }
        return undefined
      }
      effect.observeAccount?.({
        actual: status.value.installerUserId || undefined,
        connectionId: status.value.appId,
        credential: 'observed_persisted'
      })
      if (observationOnly) {
        return 'expired'
      }
      const saved = await record({ appId, teamId, ownerUserId: account }, beforeEffect)
      return saved.ok ? 'connected' : 'failed'
    })
  })
}
