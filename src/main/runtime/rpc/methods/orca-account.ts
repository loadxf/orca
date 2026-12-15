import { defineMethod, defineStreamingMethod, InvalidArgumentError, type RpcContext } from '../core'
import type { OrcaAccountSignInStatus } from '../../../../shared/orca-account-server-sign-in'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  willyEffectGuard,
  willyProviderCompletion
} from '../../../fork-assistant/willy-owner-authority'
import { willyEnrollmentArgs } from '../../../../shared/fork-assistant/willy-provider-enrollment'
import {
  enrollmentFlowOwner,
  keepEnrollmentFlow,
  localEnrollmentOwner,
  trustedEnrollmentBrowser
} from './verified-enrollment'
import { rpcCallerOperationKey } from '../callers/rpc-caller-identity'
import type { OrcaServerSignIn } from '../../../orca-profiles/orca-server-sign-in'
import { resolveOrcaServerSignIn } from '../../../orca-profiles/orca-server-sign-in-slot'
import {
  assertWillyBusinessEffectCurrent,
  currentWillyBusinessEffect
} from '../../../fork-assistant/willy-effect-context'
import { ensureActiveOrcaProfile } from '../../../orca-profiles/profile-index-store'
import { getProfileUserDataPath } from '../../../orca-profiles/profile-storage-paths'
import {
  OrcaAccountSelectOrgParams,
  OrcaAccountSignInCompleteParams,
  OrcaAccountSignInFlowParams,
  OrcaAccountSignInStartParams,
  OrcaAccountSignInWaitParams,
  OrcaAccountSignOutParams,
  OrcaAccountUnsubscribeParams
} from '../../../../shared/rpc-contract/orca-account-params'

// Per-process counter: same-millisecond subscriptions must not evict each other's cleanup.
let subscriptionSeq = 0
const startMethod = 'orcaAccount.signIn.start'

function enrollmentStatus({ flowId, provider, revision, phase }: OrcaAccountSignInStatus) {
  return { flowId, provider, revision, phase, hostBrowser: true as const }
}

async function server(): Promise<OrcaServerSignIn> {
  const installed = await resolveOrcaServerSignIn()
  if (!installed) {
    throw new Error('Signing in to Orca is not available on this host. Update Orca on it.')
  }
  return installed
}

function flowOwner({ caller }: Pick<RpcContext, 'caller'>): string {
  if (!caller) {
    throw new Error('This client cannot sign this host in.')
  }
  return rpcCallerOperationKey(caller)
}

// `workspace`: anyone who can run commands here could run the sign-in in a terminal anyway.
export const ORCA_ACCOUNT_METHODS = [
  defineMethod({
    name: 'orcaAccount.status',
    permission: 'workspace',
    params: null,
    handler: async () => (await server()).status()
  }),
  defineMethod({
    name: 'orcaAccount.signIn.start',
    permission: 'workspace',
    params: OrcaAccountSignInStartParams,
    handler: async (params, ctx) => {
      const intent = params.switchAccount ? 'switch-account' : 'sign-in'
      if (!params.enrollment) {
        return (await server()).startSignIn(flowOwner(ctx), intent, {
          approveInBrowser: params.approveInBrowser
        })
      }
      const actor = forkCallerOf(ctx)
      const args = willyEnrollmentArgs(startMethod, params)
      const owner = localEnrollmentOwner(ctx, startMethod)
      const beforeEffect = args && willyEffectGuard(actor, startMethod, args)
      if (!owner || !beforeEffect) {
        throw new InvalidArgumentError(
          'Account enrollment requires a verified local request with an exact profile and user.'
        )
      }
      const open = trustedEnrollmentBrowser()
      const account = await server()
      beforeEffect()
      const flow = account.startEnrollment(owner, intent, {
        ...params.enrollment,
        beforeEffect,
        open,
        settled: willyProviderCompletion(actor, startMethod)
      })
      keepEnrollmentFlow(ctx, flow.flowId, owner)
      return enrollmentStatus(flow)
    }
  }),
  defineMethod({
    name: 'orcaAccount.signIn.wait',
    permission: 'workspace',
    params: OrcaAccountSignInWaitParams,
    handler: async ({ flowId, afterRevision }, ctx) => {
      const owner = enrollmentFlowOwner(ctx, startMethod, flowId)
      const status = await (
        await server()
      ).waitSignIn(owner ?? flowOwner(ctx), flowId, afterRevision, ctx.signal)
      return owner ? enrollmentStatus(status) : status
    }
  }),
  defineMethod({
    name: 'orcaAccount.signIn.complete',
    permission: 'workspace',
    params: OrcaAccountSignInCompleteParams,
    handler: async ({ flowId, code, state, redirectUri }, ctx) => {
      if (enrollmentFlowOwner(ctx, startMethod, flowId)) {
        throw new InvalidArgumentError('Complete this enrollment in the provider browser.')
      }
      return (await server()).completeSignIn(flowOwner(ctx), flowId, { code, state, redirectUri })
    }
  }),
  defineMethod({
    name: 'orcaAccount.signIn.cancel',
    permission: 'workspace',
    params: OrcaAccountSignInFlowParams,
    handler: async ({ flowId }, ctx) => {
      const owner = enrollmentFlowOwner(ctx, startMethod, flowId)
      const status = await (await server()).cancelSignIn(owner ?? flowOwner(ctx), flowId)
      return owner ? enrollmentStatus(status) : status
    }
  }),
  defineMethod({
    name: 'orcaAccount.selectOrg',
    permission: 'workspace',
    params: OrcaAccountSelectOrgParams,
    handler: async ({ orgId }) => (await server()).selectOrg(orgId)
  }),
  defineMethod({
    name: 'orcaAccount.signOut',
    permission: 'workspace',
    params: OrcaAccountSignOutParams,
    handler: async (params) => {
      const installed = await server()
      if (
        params?.profileId !== undefined &&
        ensureActiveOrcaProfile(getProfileUserDataPath()).profile.id !== params.profileId
      ) {
        throw new Error('The selected Orca profile is no longer active.')
      }
      const verified = currentWillyBusinessEffect()
      assertWillyBusinessEffectCurrent()
      const result = await installed.signOut()
      if (verified && result.state === 'signed-in') {
        throw new Error('The active Orca account changed before sign-out completed.')
      }
      return result
    }
  }),
  defineStreamingMethod({
    name: 'orcaAccount.subscribe',
    permission: 'workspace',
    params: null,
    handler: async (_params, { runtime, connectionId }, emit) => {
      const account = await server()
      await new Promise<void>((resolve) => {
        const unsubscribe = account.onChanged((status) => emit({ type: 'status', status }))
        const subscriptionId = `orca-account-${connectionId ?? 'inproc'}-${++subscriptionSeq}`
        runtime.registerSubscriptionCleanup(
          subscriptionId,
          () => {
            unsubscribe()
            emit({ type: 'end' })
            resolve()
          },
          connectionId
        )
        emit({ type: 'ready', subscriptionId, status: account.status() })
      })
    }
  }),
  defineMethod({
    name: 'orcaAccount.unsubscribe',
    permission: 'workspace',
    params: OrcaAccountUnsubscribeParams,
    handler: async ({ subscriptionId }, { runtime, connectionId }) => {
      const expectedPrefix = `orca-account-${connectionId ?? 'inproc'}-`
      if (!subscriptionId.startsWith(expectedPrefix)) {
        return { unsubscribed: false }
      }
      const unsubscribed = runtime.cleanupSubscriptionIfOwnedByConnection(
        subscriptionId,
        connectionId
      )
      return { unsubscribed }
    }
  })
]
