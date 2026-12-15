import type { RpcContext } from '../runtime/rpc/core'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { GoogleSignInStartParams } from '../../shared/rpc-contract/google-params'
import { ProviderCheckStart } from '../../shared/rpc-contract/provider-check-params'

export const GOOGLE_PROVIDER_CHECK = 'google.signIn.start'
export const PROVIDER_CHECK = 'bots.providerCheck.start'

export function isWillyProviderCheck(method: string): boolean {
  return method === GOOGLE_PROVIDER_CHECK || method === PROVIDER_CHECK
}

export function willyProviderCheckArgs(method: string, raw: unknown) {
  if (method === PROVIDER_CHECK) {
    return ProviderCheckStart.safeParse(raw).data
  }
  if (method !== GOOGLE_PROVIDER_CHECK) {
    return undefined
  }
  const params = GoogleSignInStartParams.safeParse(raw).data
  if (
    params?.account &&
    !params.enrollment &&
    !params.services &&
    !params.currentApp &&
    params.callerLoopbackPort === undefined
  ) {
    return { account: params.account }
  }
  return undefined
}

export function localProviderCheckActor(context: RpcContext) {
  const actor = forkCallerOf(context)
  if (
    context.localAgentSocket === true &&
    !context.pairedDeviceId &&
    !context.plugin &&
    context.caller?.kind === 'local-cli' &&
    (context.callerScope === undefined || context.callerScope.kind === 'owner') &&
    actor.kind === 'bot' &&
    !actor.agent &&
    actor.botId === WILLY_BOT_ID
  ) {
    return actor
  }
  return undefined
}

export function googleProviderCheckOwner(context: RpcContext): string | undefined {
  const actor = localProviderCheckActor(context)
  return actor && `willy-google-check:${actor.sessionId}`
}
