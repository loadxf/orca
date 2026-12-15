import { readHostedRunningTurn } from '../fork-bots/fork-chat-running-turn'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { sessionCallerOf } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import type { RpcContext, RpcRequest } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { assistantProviderInput } from './assistant-owner-input'
import {
  isolatesOutsideAssistantContext,
  outsideOwnerLaunch
} from './assistant-outside-owner-launch'

export async function isOutsideAssistantOwnerToolCall(
  request: RpcRequest,
  context: RpcContext
): Promise<boolean> {
  const caller = forkCallerOf(context)
  if (
    caller.kind !== 'bot' ||
    caller.agent ||
    caller.botId !== assistantBotId() ||
    caller.launchFence === undefined ||
    context.caller?.kind !== 'local-cli' ||
    (context.callerScope !== undefined && context.callerScope.kind !== 'owner') ||
    context.plugin ||
    context.pairedDeviceId ||
    context.orchestrationCaller?.kind === 'peer'
  ) {
    return false
  }
  const named = [
    sessionCallerOf(context.orchestrationCaller)?.sessionId,
    request.orchestrationCompatibilityEvidence?.agentSessionId,
    typeof request.params === 'object' && request.params !== null
      ? Object.getOwnPropertyDescriptor(request.params, 'callerSessionId')?.value
      : undefined
  ]
  if (named.some((id) => id !== undefined && id !== caller.sessionId)) {
    return false
  }
  const host = getStructuredAgentSessionHost()
  const record = host?.deps.store.getRecord(caller.sessionId)
  if (
    !host ||
    !record ||
    !isolatesOutsideAssistantContext(record) ||
    outsideOwnerLaunch(record)?.fence !== caller.launchFence
  ) {
    return false
  }
  const turn = await readHostedRunningTurn(host, caller.sessionId)
  return (
    !!turn && !!assistantProviderInput(host.deps.store, caller, turn.messages, turn.submissions)
  )
}
