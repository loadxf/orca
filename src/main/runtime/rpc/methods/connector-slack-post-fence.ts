import type { z } from 'zod'
import { botSlackApps } from '../../../../shared/bot-types'
import { willySlackPostArgs } from '../../../../shared/fork-assistant/willy-slack-action'
import type { ConnectorAct } from '../../../../shared/rpc-contract/connectors/connector-params'
import { botOfSession } from '../../../bots/bot-session-tabs'
import type { ConnectorCloud } from '../../../connector-cloud/connector-cloud'
import type { ConnectorTransport } from '../../../connector-cloud/connector-machine'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { willyEffectGuard } from '../../../fork-assistant/willy-owner-authority'
import { InvalidArgumentError, type RpcContext } from '../core'

export function slackPostTransport(
  cloud: ConnectorCloud,
  params: z.output<typeof ConnectorAct>,
  context: RpcContext,
  botId: string
): ConnectorTransport {
  if (!params.expectedSender) {
    return cloud
  }
  const args = willySlackPostArgs('connector.act', params)
  const actor = forkCallerOf(context)
  if (
    !args ||
    (actor.kind === 'bot' && (actor.botId !== botId || actor.sessionId !== params.sessionId))
  ) {
    throw new InvalidArgumentError(
      'Name your own Slack app, an exact channel ref and a single text post.'
    )
  }
  const [, teamId] = args.ref.split(':')
  const authorize = willyEffectGuard(actor, 'connector.act', args)
  const beforeSend = () => {
    const current = botOfSession(context.runtime.bots, params.sessionId)
    const linked = current && botSlackApps(current).filter((app) => app.teamId === teamId)
    if (
      context.runtime.getConnectorCloud() !== cloud ||
      cloud.signedInAccount() !== args.expectedSender.accountId ||
      current?.id !== botId ||
      linked?.length !== 1 ||
      linked[0]?.appId !== args.expectedSender.appId
    ) {
      throw new InvalidArgumentError('The named Slack account or bot app is no longer connected.')
    }
    authorize?.()
  }
  return {
    call: (path, body, schema, options) =>
      cloud.call(path, body, schema, { ...options, beforeSend })
  }
}
