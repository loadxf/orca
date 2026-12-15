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
import { forkCallerOf, resolveForkCaller, setForkCaller } from '../../fork-bots/fork-caller'
import { assertAssistantSettingsCaller } from '../../fork-assistant/assistant-settings-guard'
import { assertAssistantOwnSettingsCaller } from '../../fork-assistant/assistant-own-settings-gate'
import {
  assertNotFromOutsideChat,
  isAssistantOutsideChat,
  outsideChatCandidates
} from '../../fork-assistant/assistant-chat-kind'
import {
  assertAssistantNotCoding,
  checksAssistantCodingRole
} from '../../fork-assistant/assistant-not-coding'
import {
  isOutsideAssistantOwnerToolCall,
  resolveAssistantOwnerTurn,
  ownerTurnRoute
} from '../../fork-assistant/assistant-owner-turn'
import { assertMayReadAssistant } from '../../fork-assistant/assistant-read-guard'
import { assertMayTypeIntoAssistantChat } from '../../fork-assistant/assistant-chat-inbox'
import { assertAssistantActsAsItself } from '../../fork-assistant/assistant-acts-as'
import { assertNotTypingIntoWorker } from '../orchestration/workers/worker-chat-read-only'
import { resolveStructuredWorkerIdentityForSession } from '../orchestration/terminal-authority/structured-sessions/structured-worker-authority'
import { noteAssistantOutsideRead } from '../../fork-assistant/assistant-outside-note-reads'
import { assistantBotId } from '../../fork-assistant/assistant-mark'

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

/** Admit a call before routing and preserve synchronous admission when no journal proof is needed. */
export function guardedRpcCallContext(
  ...args: Parameters<typeof rpcCallContext>
): RpcContext | Promise<RpcContext> {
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
  const caller = forkCallerOf(context)
  const candidate =
    caller.kind === 'bot' &&
    (ownerTurnRoute(request.method) ||
      checksAssistantCodingRole(request.method, request.params, caller.botId)) &&
    caller.botId === assistantBotId()
  if (!candidate) {
    assertAssistantSettingsCaller(request.method, request.params, context)
  }
  const outside = outsideChatCandidates(request, context)
  const isHome = (id: string) => runtime.bots.list().some((bot) => bot.chatSessionId === id)
  if (caller.kind === 'bot' && isAssistantOutsideChat(caller.sessionId, undefined, isHome)) {
    return isOutsideAssistantOwnerToolCall(request, context).then((proved) => {
      assertNotFromOutsideChat(
        proved ? outside.filter((id) => id !== caller.sessionId) : outside,
        isHome
      )
      return afterOutsideGuard(request, context, params, candidate)
    })
  }
  assertNotFromOutsideChat(outside, isHome)
  return afterOutsideGuard(request, context, params, candidate)
}

function afterOutsideGuard(
  request: RpcRequest,
  context: RpcContext,
  params: unknown,
  candidate: boolean
): RpcContext | Promise<RpcContext> {
  noteAssistantOutsideRead(request, context)
  if (candidate) {
    const proof = resolveAssistantOwnerTurn(request, context, params)
    if (proof) {
      return proof.then(() => finishAssistantGuards(request, context, true))
    }
  }
  return finishAssistantGuards(request, context, candidate)
}

function finishAssistantGuards(
  request: RpcRequest,
  context: RpcContext,
  candidate: boolean
): RpcContext {
  if (candidate) {
    assertAssistantSettingsCaller(request.method, request.params, context)
  }
  assertAssistantNotCoding(request, context)
  assertMayReadAssistant(request, context)
  assertMayTypeIntoAssistantChat(request, context)
  assertNotTypingIntoWorker(
    request,
    context,
    // Only a database already there: a profile that never ran orchestration has no workers, and a
    // person's send must not create one.
    (sessionId) =>
      resolveStructuredWorkerIdentityForSession(
        sessionId,
        context.runtime.getExistingOrchestrationDb()
      ) !== null
  )
  return context
}
