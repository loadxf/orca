// `bots.connect.*`: "Connect Linear" / "Connect GitHub" in one trip, run on this host as its own Orca
// account. The client opens the page this answers (for a server, in the server's own browser session,
// so the return reaches this host's loopback), then waits here for the trip's end.
import {
  ConnectorConnectCancel,
  ConnectorConnectRedeemParams,
  ConnectorConnectStart,
  ConnectorConnectWait
} from '../../../../shared/rpc-contract/bots-connector-setup-params'
import {
  cancelConnectorConnect,
  connectConnector,
  redeemConnectorFallback
} from '../../../connector-cloud/connector-connect'
import {
  startConnectorTrip,
  waitConnectorTrip
} from '../../../connector-cloud/connector-connect-trips'
import { keepConnectedLinearLogin } from '../../../linear/accounts/linear-login-store'
import { CONNECTOR_CONNECT_CODE_PATTERN } from '../../../../../cloud/packages/connector-contract/src/connect-messages'
import type { ConnectorConnectSource } from '../../../../shared/connectors/connector-cloud-contract'
import { defineMethod, InvalidArgumentError } from '../core'
import { withHostCloudClient } from './bots-slack'
import { getSecretStore } from '../../../../shared/secure-storage/secret-store'
import { startVerifiedHostedSetup, verifiedHostedSetupStatus } from './verified-hosted-setup'
import { CONNECT_ACCOUNT_CHANGED } from '../../../connector-cloud/connector-connect'

// Linear's link hands the linked user's own sign-in to this host, which keeps it.
const keepLogin = (source: ConnectorConnectSource) =>
  source === 'linear' ? keepConnectedLinearLogin : undefined

export const BOT_CONNECT_METHODS = [
  defineMethod({
    name: 'bots.connect.start',
    permission: 'accounts-admin',
    params: ConnectorConnectStart,
    handler: async (params, context) => {
      const { source, switchAccount, addAccess, returnTo } = params
      if (params.ownerBrowser) {
        const flow = startVerifiedHostedSetup(
          context,
          'bots.connect.start',
          params,
          async (effect) => {
            const cloud = context.runtime.getConnectorCloud()
            const owner = cloud?.signedInAccount()
            if (!owner || (source === 'linear' && !getSecretStore().isEncryptionAvailable())) {
              return 'failed'
            }
            const beforeEffect = () => {
              effect.beforeEffect()
              if (cloud?.signedInAccount() !== owner) {
                throw new Error(CONNECT_ACCOUNT_CHANGED)
              }
            }
            const linked = await withHostCloudClient(context, (client) =>
              connectConnector(source, client, {
                switchAccount,
                addAccess,
                openExternal: effect.open,
                hosted: {
                  beforeEffect,
                  signal: effect.signal,
                  observationSignal: effect.observationSignal,
                  providerStarted: effect.providerStarted,
                  observeLateReturn: effect.observeLateReturn,
                  observeLinked: (link) =>
                    effect.observeAccount?.({
                      actual: link.identity.userId,
                      credential: 'observed_persisted'
                    })
                },
                ...(source === 'linear'
                  ? {
                      keepLogin: (login, link) =>
                        keepConnectedLinearLogin(login, link, beforeEffect)
                    }
                  : {})
              })
            )
            if (!linked.ok || !linked.value) {
              return !linked.ok && linked.error === 'expired' ? 'expired' : 'failed'
            }
            const { install } = linked.value
            if (install === 'requested' || install === 'needs_admin') {
              return 'provider_approval_required'
            }
            return addAccess && install !== 'installed' ? 'linked_without_install' : 'connected'
          }
        )
        return { ok: true as const, value: { tripId: flow.flowId, state: flow.state } }
      }
      return withHostCloudClient(context, (client) =>
        startConnectorTrip(source, client, {
          switchAccount,
          keepLogin: keepLogin(source),
          ...(source === 'github' && addAccess ? { addAccess } : {}),
          ...(returnTo ? { returnTo } : {})
        })
      )
    }
  }),
  defineMethod({
    name: 'bots.connect.wait',
    permission: 'accounts-admin',
    params: ConnectorConnectWait,
    handler: async ({ tripId }, context) =>
      verifiedHostedSetupStatus(context, tripId) ?? waitConnectorTrip(tripId, context.signal)
  }),
  defineMethod({
    name: 'bots.connect.cancel',
    permission: 'accounts-admin',
    params: ConnectorConnectCancel,
    handler: async ({ source }) => {
      cancelConnectorConnect(source)
      return { cancelled: true }
    }
  }),
  defineMethod({
    name: 'bots.connect.redeem',
    permission: 'accounts-admin',
    params: ConnectorConnectRedeemParams,
    handler: async ({ source, result }, context) => {
      if (!CONNECTOR_CONNECT_CODE_PATTERN.test(result)) {
        throw new InvalidArgumentError('That is not an Orca connect link.')
      }
      return withHostCloudClient(context, (client) =>
        redeemConnectorFallback(source, client, result, keepLogin(source))
      )
    }
  })
]
