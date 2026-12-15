import {
  AGENT_SESSION_ACCEPTED_SEND_RUNTIME_CAPABILITY,
  AGENT_SESSION_PENDING_SEND_RESULT_RUNTIME_CAPABILITY
} from '../../../../../../shared/agent-session/capabilities/agent-session-runtime-capabilities'
import { agentSessionSendSubmission } from '../../../../../../shared/agent-session/agent-session-wire'
import type { StructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { STRUCTURED_AGENT_SESSION_START_WAIT_MS } from '../../../../../native-chat/agent-session-wire/delivery/structured-agent-session-send-settlement'
import type { RpcContext } from '../../../core'
import {
  requireStructuredSessionHost,
  structuredCallerFor
} from '../creation/structured-agent-session-gate'
import { readsQueuedImageCards } from '../attachments/structured-agent-session-queued-image-capability'
import { recordMobileChatSend } from '../../../../../telemetry/mobile-client-telemetry'
import { typedByOf } from '../../../callers/rpc-caller-typed-by'
import { isOwnerRpcCaller } from '../../../../../fork-pairing/owner-caller'
import { assistantBotId } from '../../../../../fork-assistant/assistant-mark'
import { forkBotOfSession } from '../../../../../fork-bots/fork-session-bot'
import {
  isLocalOwnerWindow,
  WILLY_BOT_ID
} from '../../../../../fork-assistant/willy-owner-identity'
import { willyComposerRequest } from '../../../../../fork-assistant/willy-clean-provider-context'

/** Older clients wait past acceptance until handoff/rejection because they cannot show later failure.
 * Command-queued replies avoid request timeout; clients predating pending replies still wait for provider response. */
export async function sendStructuredAgentSessionForClient(
  params: Parameters<StructuredAgentSessionHost['send']>[1],
  context: RpcContext
) {
  if (params.envelope.sessionId.startsWith('bot-group-')) {
    throw new Error('Send through the group conversation to preserve its audience and provenance.')
  }
  const host = requireStructuredSessionHost(context, params.envelope.sessionId)
  // Person provenance lets undelivered text recover as an ordinary queued card.
  const typedBy = typedByOf(context)
  const { sessionId } = params.envelope
  const body = { ...params.body, typedBy }
  const bot =
    !context.plugin && isOwnerRpcCaller(context.caller) ? forkBotOfSession(sessionId) : null
  const assistantOwnerSend = !!bot && !bot.agent && bot.botId === assistantBotId()
  const ownerComposer =
    isLocalOwnerWindow(context) &&
    context.localOwnerComposer === true &&
    typedBy?.by === 'host' &&
    !params.usageLimitContinuationOfTurnItemId
  const richInput =
    !!params.body.skills?.length || params.body.blocks.some(({ type }) => type !== 'text')
  const request = ownerComposer && !richInput ? willyComposerRequest(params.body.blocks) : undefined
  const result = await host.send(structuredCallerFor(context), {
    ...params,
    body,
    userSend: true,
    assistantOwnerSend:
      assistantOwnerSend && bot.botId === WILLY_BOT_ID
        ? request === 'standalone'
          ? 'local-owner'
          : typedBy?.by === 'device' || request === 'confirmation' || (ownerComposer && richInput)
            ? true
            : undefined
        : assistantOwnerSend
          ? true
          : undefined,
    queuedImageCards: readsQueuedImageCards(context)
  })
  recordMobileChatSend(context.clientKind, host.sessionAgent(params.envelope.sessionId), result)
  const capabilities = context.clientCapabilities ?? []
  if (
    !result.ok ||
    // Queue receipts replay unchanged, including to older clients.
    agentSessionSendSubmission(result.value)?.dispatchState !== 'pending' ||
    context.clientKind === undefined ||
    capabilities.includes(AGENT_SESSION_ACCEPTED_SEND_RUNTIME_CAPABILITY)
  ) {
    return result
  }
  // The start that used to run before the reply now runs after acceptance, so both waits cover it.
  const settled = await host.waitForSendSettlement(
    params.envelope.sessionId,
    result.value.clientMessageId,
    {
      until: capabilities.includes(AGENT_SESSION_PENDING_SEND_RESULT_RUNTIME_CAPABILITY)
        ? 'handed-over-or-behind-command'
        : 'answered',
      budgetMs: STRUCTURED_AGENT_SESSION_START_WAIT_MS,
      ...(context.signal ? { signal: context.signal } : {})
    }
  )
  return settled ? { ...result, ...settled } : result
}
