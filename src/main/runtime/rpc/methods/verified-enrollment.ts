import { forkCallerOf } from '../../../fork-bots/fork-caller'
import type { RpcContext } from '../core'
import { InvalidArgumentError } from '../core'
import { getBotToolSignInBrowser } from '../../../bots/tool-oauth/bot-tool-sign-in-browser-slot'

const flows = new WeakMap<RpcContext['runtime'], Map<string, string>>()

export function trustedEnrollmentBrowser() {
  const open = getBotToolSignInBrowser()
  if (!open) {
    throw new InvalidArgumentError('Provider enrollment requires a trusted browser on this host.')
  }
  return (address: string) => {
    const url = new URL(address)
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new InvalidArgumentError('The provider did not supply a secure browser URL.')
    }
    return open(url.href)
  }
}

export function localEnrollmentOwner(context: RpcContext, method: string): string | undefined {
  const actor = forkCallerOf(context)
  if (
    context.localAgentSocket === true &&
    context.caller?.kind === 'local-cli' &&
    !context.pairedDeviceId &&
    !context.plugin &&
    actor.kind === 'bot' &&
    (!context.callerScope || context.callerScope.kind === 'owner')
  ) {
    return `provider-enrollment:${method}:${actor.botId}:${actor.sessionId}`
  }
  return undefined
}

export function keepEnrollmentFlow(context: RpcContext, flowId: string, owner: string): void {
  const owned = flows.get(context.runtime) ?? new Map<string, string>()
  owned.set(flowId, owner)
  flows.set(context.runtime, owned)
  setTimeout(() => owned.delete(flowId), 11 * 60_000).unref()
}

export function enrollmentFlowOwner(
  context: RpcContext,
  method: string,
  flowId: string
): string | undefined {
  const owner = flows.get(context.runtime)?.get(flowId)
  if (owner && localEnrollmentOwner(context, method) !== owner) {
    throw new InvalidArgumentError('This provider enrollment does not belong to this session.')
  }
  return owner
}
