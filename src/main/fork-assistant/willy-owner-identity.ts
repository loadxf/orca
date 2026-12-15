import type { RpcContext } from '../runtime/rpc/core'

export const WILLY_BOT_ID = '19634c8a-9387-477b-88c5-ecf1472e2510'

export function isLocalOwnerWindow(
  context: Pick<RpcContext, 'caller' | 'callerScope' | 'localOwnerWindow' | 'plugin'>
): boolean {
  return (
    context.localOwnerWindow === true &&
    context.caller?.kind === 'desktop' &&
    !context.plugin &&
    (context.callerScope === undefined || context.callerScope.kind === 'owner')
  )
}
