import { assistantAskReviews } from '../../../fork-assistant/assistant-ask-review'
import { assistantBotId } from '../../../fork-assistant/assistant-mark'
import { isYourDevice } from '../../../fork-pairing/owner-rule'
import { getActiveForkStore } from '../../../fork-store/fork-store'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'

function assertOwnerPhone(context: RpcContext): void {
  const { caller, callerScope } = context
  if (
    context.clientKind !== 'mobile' ||
    callerScope?.kind !== 'mobile' ||
    callerScope.delegated !== false ||
    !context.authenticatedCallerFingerprint ||
    caller?.kind !== 'paired-device' ||
    caller.agent ||
    caller.deviceId !== context.pairedDeviceId ||
    !isYourDevice(caller.deviceId)
  ) {
    throw new InvalidArgumentError(
      'Desktop review status requires an owner phone paired directly to this computer.'
    )
  }
}

export const BOT_DESKTOP_REVIEW_PENDING_METHOD = defineMethod({
  name: 'bots.desktopReview.pending',
  permission: 'workspace',
  params: null,
  handler: async (_params, context): Promise<boolean> => {
    assertOwnerPhone(context)
    const store = getActiveForkStore()
    const bots = new Set(context.runtime.bots.list().map(({ id }) => id))
    const legacyBot = assistantBotId(store)
    const asks = await assistantAskReviews(
      context.runtime,
      (ask) => {
        const { origin } = ask
        return (
          ask.status === 'waiting' &&
          !ask.decisionUnavailable &&
          (origin
            ? origin.hostId === 'local' && bots.has(origin.botId)
            : legacyBot !== null && bots.has(legacyBot))
        )
      },
      'briefing'
    )
    // A draft read can outlast revocation or a profile change.
    assertOwnerPhone(context)
    context.signal?.throwIfAborted()
    return getActiveForkStore() === store && asks.some((ask) => !ask.approvalUnavailable)
  }
})
