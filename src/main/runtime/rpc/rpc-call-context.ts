import type { OrcaRuntimeService } from '../orca-runtime'
import type { OrchestrationEntryCaller } from '../orchestration/addressing/orchestration-caller-identity'
import type { RpcContext, RpcRequest } from './core'
import type { RpcCallerScope } from './callers/rpc-caller-scope'
import {
  rpcContextFromTransport,
  type RpcDispatchStreamingOptions
} from './dispatch/dispatcher-stream-options'
import { assertLookAroundMayCall } from './look-around-rpc-guard'
import { assertTeamAllowsBrowserRpc } from '../../browser/browser-team-policy'
import { resolveForkCaller, setForkCaller } from '../../fork-bots/fork-caller'
import { assertAssistantSettingsCaller } from '../../fork-assistant/assistant-settings-guard'
import { assertAssistantOwnSettingsCaller } from '../../fork-assistant/assistant-own-settings-gate'
import {
  assertNotFromOutsideChat,
  outsideChatCandidates
} from '../../fork-assistant/assistant-chat-kind'
import { assertAssistantNotCoding } from '../../fork-assistant/assistant-not-coding'
import { assertMayReadAssistant } from '../../fork-assistant/assistant-read-guard'
import { assertMayTypeIntoAssistantChat } from '../../fork-assistant/assistant-chat-inbox'
import { assertAssistantActsAsItself } from '../../fork-assistant/assistant-acts-as'
import { assertNotTypingIntoWorker } from '../orchestration/workers/worker-chat-read-only'
import { resolveStructuredWorkerIdentityForSession } from '../orchestration/terminal-authority/structured-sessions/structured-worker-authority'

/** A call's context. Handlers see the scope admission checked, which a pinned dispatcher sets for every call. */
export function rpcCallContext(
  runtime: OrcaRuntimeService,
  request: RpcRequest,
  options: RpcDispatchStreamingOptions | undefined,
  pinned: RpcCallerScope | undefined,
  caller: OrchestrationEntryCaller | undefined,
  params: unknown
): RpcContext {
  const scoped = pinned ? { ...options, callerScope: pinned } : options
  const context = rpcContextFromTransport(runtime, request, scoped, caller, params)
  assertTeamAllowsBrowserRpc(request.method, context.caller)
  return context
}

/** A unary call's context, refused before any routing when a bot's look-around or tidy-up run may not make it. */
export function guardedRpcCallContext(...args: Parameters<typeof rpcCallContext>): RpcContext {
  const context = rpcCallContext(...args)
  const [runtime, request, , , , params] = args
  assertLookAroundMayCall(runtime, request, context.pairedDeviceId, params)
  // The token rides in the request envelope (an older CLI put it in the raw params).
  setForkCaller(
    context,
    resolveForkCaller(request.method, request.params, context.caller, request.forkCallerToken)
  )
  // Before the ask-first hold below, so an agent's call is refused, never queued for approval.
  assertAssistantOwnSettingsCaller(request.method, context)
  assertAssistantActsAsItself(request, context)
  assertAssistantSettingsCaller(request.method, request.params, context)
  assertNotFromOutsideChat(outsideChatCandidates(request, context), (id) =>
    runtime.bots.list().some((bot) => bot.chatSessionId === id)
  )
  assertAssistantNotCoding(request, context)
  assertMayReadAssistant(request, context)
  assertMayTypeIntoAssistantChat(request, context)
  assertNotTypingIntoWorker(
    request,
    context,
    // Only a database already there: a profile that never ran orchestration has no workers, and a
    // person's send must not create one.
    (sessionId) =>
      resolveStructuredWorkerIdentityForSession(sessionId, runtime.getExistingOrchestrationDb()) !==
      null
  )
  return context
}
