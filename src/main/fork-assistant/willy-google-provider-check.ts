import type { RpcContext } from '../runtime/rpc/core'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { GoogleSignInStartParams } from '../../shared/rpc-contract/google-params'

export const GOOGLE_PROVIDER_CHECK = 'google.signIn.start'
export const GOOGLE_PROVIDER_CHECK_OWNER = 'willy-google-check:'

export function willyGoogleProviderCheckArgs(method: string, raw: unknown) {
  if (method !== GOOGLE_PROVIDER_CHECK) {
    return undefined
  }
  const params = GoogleSignInStartParams.safeParse(raw).data
  if (
    params?.account &&
    !params.services &&
    !params.currentApp &&
    params.callerLoopbackPort === undefined
  ) {
    return { account: params.account }
  }
  return undefined
}

export function googleProviderCheckOwner(context: RpcContext): string | undefined {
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
    return `${GOOGLE_PROVIDER_CHECK_OWNER}${actor.sessionId}`
  }
  return undefined
}
