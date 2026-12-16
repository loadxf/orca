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
  resolveAssistantOwnerTurn,
  ownerTurnRoute
} from '../../fork-assistant/assistant-owner-turn'
import { isOutsideAssistantOwnerToolCall } from '../../fork-assistant/assistant-outside-tool-call'
import { assertMayReadAssistant } from '../../fork-assistant/assistant-read-guard'
import { assertMayTypeIntoAssistantChat } from '../../fork-assistant/assistant-chat-inbox'
import { assertAssistantActsAsItself } from '../../fork-assistant/assistant-acts-as'
import { assertNotTypingIntoWorker } from '../orchestration/workers/worker-chat-read-only'
import { resolveStructuredWorkerIdentityForSession } from '../orchestration/terminal-authority/structured-sessions/structured-worker-authority'
import { noteAssistantOutsideRead } from '../../fork-assistant/assistant-outside-note-reads'
import { assistantBotId } from '../../fork-assistant/assistant-mark'
import { willyAuthority } from '../../fork-assistant/willy-owner-authority'
import {
  isWillyIntegrationAction,
  willyBusinessRoute
} from '../../fork-assistant/willy-business-routes'
import { isWillyDelegatedMethod } from '../../fork-assistant/willy-delegated-action'
import { willyOrdinaryOperation } from '../../fork-assistant/willy-ordinary-catalog'
import { WILLY_BOT_ID } from '../../fork-assistant/willy-owner-identity'
import { willyDelegation } from '../../fork-assistant/willy-delegation'
import { hasWillyTaskInput } from '../../fork-assistant/assistant-owner-input'
import {
  isWillyHostedSetupMethod,
  willyHostedSetupArgs
} from '../../../shared/fork-assistant/willy-hosted-setup'
import { googleProviderCheckOwner } from '../../fork-assistant/willy-provider-check'
import { enrollmentFlowOwner } from './methods/verified-enrollment'
import { verifiedHostedSetupStatus } from './methods/verified-hosted-setup'
import { isHostedToolEnrollment } from '../../bots/tool-oauth/bot-tool-sign-in-attempts'
import {
  LOCAL_ACCOUNT_ENROLL,
  LOCAL_ACCOUNT_ENROLL_STATUS
} from '../../../shared/rpc-contract/accounts/local-account-enrollment-params'
import { isStatusSweepRpcMethod } from '../../../shared/fork-bots/fork-status-sweep'
import {
  assertStatusSweepAuthorized,
  runtimeStatusSweepDeps
} from '../../fork-bots/fork-status-sweep-deps'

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
  assertAssistantActsAsItself(request, context)
  if (
    isWillyHostedSetupMethod(request.method) &&
    typeof params === 'object' &&
    params &&
    'ownerBrowser' in params &&
    params.ownerBrowser === true &&
    !willyHostedSetupArgs(request.method, request.params)
  ) {
    throw new Error('The hosted setup contains unsupported target fields.')
  }
  const caller = forkCallerOf(context)
  const googleFlow =
    typeof params === 'object' &&
    params !== null &&
    'flowId' in params &&
    typeof params.flowId === 'string' &&
    ['google.finishSignIn', 'google.signIn.wait', 'google.signIn.cancel'].includes(request.method)
      ? enrollmentFlowOwner(context, 'google.signIn.start', params.flowId)
      : undefined
  if (
    request.method === 'google.finishSignIn' &&
    (googleFlow || googleProviderCheckOwner(context))
  ) {
    throw new Error('Finish the provider check in the Google browser tab.')
  }
  if (
    typeof params === 'object' &&
    params !== null &&
    'flowId' in params &&
    typeof params.flowId === 'string'
  ) {
    const manualOrcaReturn =
      request.method === 'orcaAccount.signIn.complete' &&
      enrollmentFlowOwner(context, 'orcaAccount.signIn.start', params.flowId)
    const manualToolReturn =
      (request.method === 'bots.tools.signIn.finish' ||
        request.method === 'mcpServers.signIn.finish') &&
      isHostedToolEnrollment(params.flowId)
    if (manualOrcaReturn || manualToolReturn) {
      throw new Error('Finish provider enrollment in the browser on this computer.')
    }
  }
  const scopedTask =
    caller.kind === 'bot' &&
    context.localAgentSocket === true &&
    (isWillyIntegrationAction(request.method) ||
      isWillyDelegatedMethod(request.method) ||
      willyOrdinaryOperation(request.method) !== undefined) &&
    hasWillyTaskInput(caller)
  const candidate =
    caller.kind === 'bot' &&
    ((caller.botId === assistantBotId() &&
      (ownerTurnRoute(request.method) ||
        (caller.botId === WILLY_BOT_ID && willyBusinessRoute(request.method, params)) ||
        checksAssistantCodingRole(request.method, request.params, caller.botId))) ||
      (context.localAgentSocket === true &&
        isWillyDelegatedMethod(request.method) &&
        (willyDelegation()?.forSession(caller.sessionId) !== undefined || scopedTask)))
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
      return afterOutsideGuard(request, context, params, {
        candidate,
        scopedTask,
        hasGoogleFlow: googleFlow !== undefined
      })
    })
  }
  assertNotFromOutsideChat(outside, isHome)
  return afterOutsideGuard(request, context, params, {
    candidate,
    scopedTask,
    hasGoogleFlow: googleFlow !== undefined
  })
}

function afterOutsideGuard(
  request: RpcRequest,
  context: RpcContext,
  params: unknown,
  admission: { candidate: boolean; scopedTask: boolean; hasGoogleFlow: boolean }
): RpcContext | Promise<RpcContext> {
  const { candidate, scopedTask, hasGoogleFlow } = admission
  const caller = forkCallerOf(context)
  const waitForIntegrationAdmission = candidate && isWillyIntegrationAction(request.method)
  const privateHostedPoll =
    request.method === 'bots.connect.wait' &&
    typeof params === 'object' &&
    params &&
    'tripId' in params &&
    typeof params.tripId === 'string' &&
    verifiedHostedSetupStatus(context, params.tripId)
  const privateProviderPoll =
    privateHostedPoll ||
    (request.method === LOCAL_ACCOUNT_ENROLL_STATUS &&
      typeof params === 'object' &&
      params &&
      'flowId' in params &&
      typeof params.flowId === 'string' &&
      verifiedHostedSetupStatus(context, params.flowId, 'local')) ||
    ((request.method === 'google.signIn.wait' || request.method === 'google.signIn.cancel') &&
      (hasGoogleFlow || googleProviderCheckOwner(context) !== undefined))
  if (!waitForIntegrationAdmission && !privateProviderPoll) {
    noteAssistantOutsideRead(request, context)
  }
  if (candidate) {
    const proof = resolveAssistantOwnerTurn(request, context, params)
    if (proof) {
      return proof.then(() => {
        if (scopedTask && !willyAuthority(caller, request.method)) {
          throw new Error(
            'assistant_delegation_refused: the operation is outside the current task scope.'
          )
        }
        if (waitForIntegrationAdmission && !willyAuthority(caller, request.method)) {
          noteAssistantOutsideRead(request, context)
        }
        return finishAssistantGuards(request, context, true)
      })
    }
  }
  if (scopedTask) {
    throw new Error('assistant_delegation_refused: the task binding is no longer current.')
  }
  if (waitForIntegrationAdmission) {
    noteAssistantOutsideRead(request, context)
  }
  return finishAssistantGuards(request, context, candidate)
}

function finishAssistantGuards(
  request: RpcRequest,
  context: RpcContext,
  candidate: boolean
): RpcContext {
  const params = request.params
  if (isStatusSweepRpcMethod(request.method)) {
    assertStatusSweepAuthorized(
      forkCallerOf(context),
      runtimeStatusSweepDeps(context.runtime),
      request.method
    )
  }
  if (
    request.method === LOCAL_ACCOUNT_ENROLL &&
    !willyAuthority(forkCallerOf(context), request.method)
  ) {
    throw new Error('Verified local authority is required to enroll this account.')
  }
  if (
    (request.method === 'orchestration.send' || request.method === 'orchestration.workerStart') &&
    typeof params === 'object' &&
    params !== null &&
    'delegation' in params &&
    params.delegation !== undefined
  ) {
    const proof = willyAuthority(forkCallerOf(context), request.method)
    if (!proof || proof.grantId || willyDelegation()?.enabled() !== true) {
      throw new Error(
        'assistant_delegation_refused: start from Willy’s verified local owner request.'
      )
    }
    if (
      request.method === 'orchestration.send' &&
      (!('type' in params) ||
        params.type !== 'handoff' ||
        !('to' in params) ||
        typeof params.to !== 'string' ||
        !params.to.startsWith('bot:') ||
        ('item' in params && params.item !== undefined) ||
        ('files' in params && params.files !== undefined))
    ) {
      throw new Error(
        'assistant_delegation_refused: use a local bot handoff without an item or attachments.'
      )
    }
  }
  // Before the ask-first hold, including when no verified request was found.
  assertAssistantOwnSettingsCaller(request.method, context)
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
