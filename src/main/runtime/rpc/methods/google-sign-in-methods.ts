import { GOOGLE_OWNER_ONLY } from '../../../bots/bot-google-access'
import type { GoogleSignInStatus } from '../../../../shared/google/google-connect-types'
import {
  GoogleFinishSignInParams,
  GoogleSignInFlowParams,
  GoogleSignInStartParams,
  GoogleSignInWaitParams
} from '../../../../shared/rpc-contract/google-params'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'
import { rpcCallerOperationKey } from '../callers/rpc-caller-identity'
import {
  assertGoogleBotAccount,
  requireGoogleConnect,
  refuseGoogleSettingsFromBot
} from '../google-caller-api'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { willyEnrollmentArgs } from '../../../../shared/fork-assistant/willy-provider-enrollment'
import {
  enrollmentFlowOwner,
  keepEnrollmentFlow,
  localEnrollmentOwner
} from './verified-enrollment'
import {
  assertWillyAuthorityCurrent,
  willyAuthority,
  willyEffectGuard,
  willyProviderCompletion
} from '../../../fork-assistant/willy-owner-authority'
import {
  GOOGLE_PROVIDER_CHECK,
  googleProviderCheckOwner,
  willyProviderCheckArgs
} from '../../../fork-assistant/willy-provider-check'

function flowOwner({ caller }: Pick<RpcContext, 'caller'>): string {
  if (!caller) {
    throw new Error('This client cannot sign Google in on this computer.')
  }
  return rpcCallerOperationKey(caller)
}

function providerCheckStatus({
  flowId,
  phase,
  revision,
  account
}: GoogleSignInStatus): GoogleSignInStatus {
  return {
    flowId,
    phase,
    revision,
    providerCheck: true,
    ...(phase === 'failed'
      ? { error: 'Google did not complete its check. See the Google browser tab for details.' }
      : {}),
    ...(account
      ? {
          account: {
            email: account.email,
            status: account.status,
            connectedAt: account.connectedAt,
            services: []
          }
        }
      : {})
  }
}

export const GOOGLE_SIGN_IN_METHODS = [
  defineMethod({
    name: 'google.signIn.start',
    permission: 'workspace',
    params: GoogleSignInStartParams,
    handler: async (params, ctx) => {
      const { botToken, callerLoopbackPort, account, services, currentApp } = params
      const actor = forkCallerOf(ctx)
      if (params.enrollment) {
        const owner = localEnrollmentOwner(ctx, GOOGLE_PROVIDER_CHECK)
        const args = willyEnrollmentArgs(GOOGLE_PROVIDER_CHECK, params)
        const effect = args && willyEffectGuard(actor, GOOGLE_PROVIDER_CHECK, args)
        if (!owner || !effect || !account || !services) {
          throw new InvalidArgumentError(
            'Name the Google account, services and app in a verified local request or grant.'
          )
        }
        const connect = await requireGoogleConnect()
        effect()
        const status = await connect.startSignIn(owner, {
          loginHint: account,
          services,
          currentApp: true,
          openBrowser: true,
          enrollment: {
            email: account,
            clientId: params.enrollment.clientId,
            current: effect,
            settled: willyProviderCompletion(actor, GOOGLE_PROVIDER_CHECK)
          }
        })
        keepEnrollmentFlow(ctx, status.flowId, owner)
        return providerCheckStatus(status)
      }
      if (willyAuthority(actor, GOOGLE_PROVIDER_CHECK)) {
        const owner = googleProviderCheckOwner(ctx)
        const args = willyProviderCheckArgs(GOOGLE_PROVIDER_CHECK, params)
        if (!owner || !args || !('account' in args)) {
          throw new InvalidArgumentError(
            'Use the host browser for an existing connected Google account.'
          )
        }
        assertGoogleBotAccount(params, ctx, args.account)
        const connect = await requireGoogleConnect()
        assertWillyAuthorityCurrent(actor)
        const beforeOpen = willyEffectGuard(actor, GOOGLE_PROVIDER_CHECK, args)
        const status = await connect.startSignIn(owner, {
          loginHint: args.account,
          openBrowser: true,
          providerCheck: {
            beforeOpen: () => {
              assertGoogleBotAccount(params, ctx, args.account)
              beforeOpen?.()
            },
            settled: willyProviderCompletion(actor, GOOGLE_PROVIDER_CHECK)
          }
        })
        return providerCheckStatus(status)
      }
      if (actor.kind === 'bot') {
        throw new InvalidArgumentError(GOOGLE_OWNER_ONLY)
      }
      refuseGoogleSettingsFromBot(botToken, ctx)
      // Only a person at this host sees a browser opened here; a paired device opens its own.
      const here = ctx.caller?.kind === 'local-cli' || ctx.caller?.kind === 'desktop'
      return (await requireGoogleConnect()).startSignIn(flowOwner(ctx), {
        ...(callerLoopbackPort !== undefined ? { callerLoopbackPort } : {}),
        ...(account ? { loginHint: account } : {}),
        ...(services ? { services } : {}),
        ...(currentApp ? { currentApp } : {}),
        openBrowser: here && callerLoopbackPort === undefined
      })
    }
  }),
  defineMethod({
    name: 'google.signIn.wait',
    permission: 'workspace',
    params: GoogleSignInWaitParams,
    handler: async ({ flowId, afterRevision }, ctx) => {
      const owner =
        enrollmentFlowOwner(ctx, GOOGLE_PROVIDER_CHECK, flowId) ?? googleProviderCheckOwner(ctx)
      const status = await (
        await requireGoogleConnect()
      ).waitSignIn(owner ?? flowOwner(ctx), flowId, afterRevision, ctx.signal)
      return owner ? providerCheckStatus(status) : status
    }
  }),
  defineMethod({
    name: 'google.finishSignIn',
    permission: 'workspace',
    params: GoogleFinishSignInParams,
    handler: async ({ flowId, address }, ctx) => {
      if (
        enrollmentFlowOwner(ctx, GOOGLE_PROVIDER_CHECK, flowId) ||
        googleProviderCheckOwner(ctx)
      ) {
        throw new InvalidArgumentError('Finish the provider check in the Google browser tab.')
      }
      return (await requireGoogleConnect()).finishSignIn(flowOwner(ctx), flowId, address)
    }
  }),
  defineMethod({
    name: 'google.signIn.cancel',
    permission: 'workspace',
    params: GoogleSignInFlowParams,
    handler: async ({ flowId }, ctx) => {
      const owner =
        enrollmentFlowOwner(ctx, GOOGLE_PROVIDER_CHECK, flowId) ?? googleProviderCheckOwner(ctx)
      const status = await (
        await requireGoogleConnect()
      ).cancelSignIn(owner ?? flowOwner(ctx), flowId)
      return owner ? providerCheckStatus(status) : status
    }
  })
] as const
