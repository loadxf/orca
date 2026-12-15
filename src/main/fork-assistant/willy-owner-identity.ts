import type { RpcContext } from '../runtime/rpc/core'

export { WILLY_BOT_ID } from '../../shared/fork-assistant/willy-owner-id'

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
