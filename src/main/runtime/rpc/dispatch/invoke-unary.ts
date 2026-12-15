import type { RpcContext, RpcMethod, RpcRequest } from '../core'
import { guardedRpcCallContext } from '../rpc-call-context'
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { OrchestrationEntryCaller } from '../../orchestration/addressing/orchestration-caller-identity'
import type { OrchestrationDispatchRouting } from '../orchestration/orchestration-dispatch-routing'
import type { RpcDispatchStreamingOptions } from './dispatcher-stream-options'
import { recordRuntimeFeatureInteraction } from './runtime-feature-interaction'
import type { RpcCallerScope } from '../callers/rpc-caller-scope'
import { runWithActiveRpcCaller } from '../callers/active-call'
import { holdForOwner } from '../../../fork-assistant/assistant-ask-hold'
import { runtimeAskAnnouncer } from '../../../fork-assistant/assistant-ask-announce'
import {
  assertWillyAuthorityCurrent,
  auditWillyAction,
  willyAuthority
} from '../../../fork-assistant/willy-owner-authority'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { isWillyIntegrationAction } from '../../../fork-assistant/willy-business-routes'
import { noteAssistantOutsideRead } from '../../../fork-assistant/assistant-outside-note-reads'
import { isWillyProviderCheck } from '../../../fork-assistant/willy-provider-check'
import { isWillyEnrollmentMethod } from '../../../../shared/fork-assistant/willy-provider-enrollment'
import { isWillyHostedSetupMethod } from '../../../../shared/fork-assistant/willy-hosted-setup'

type AdmittedUnaryCall = {
  request: RpcRequest
  method: RpcMethod
  params: unknown
  caller: OrchestrationEntryCaller | undefined
}

export async function invokeUnary(
  runtime: OrcaRuntimeService,
  orchestrationRouting: OrchestrationDispatchRouting,
  scope: RpcCallerScope | undefined,
  admission: AdmittedUnaryCall,
  options: RpcDispatchStreamingOptions | undefined
): Promise<unknown> {
  const { request, params, caller } = admission
  const guarded = guardedRpcCallContext(runtime, request, options, scope, caller, params)
  const context = guarded instanceof Promise ? await guarded : guarded
  const actor = forkCallerOf(context)
  return auditWillyAction(actor, async () => {
    const taintResult =
      !isWillyProviderCheck(request.method) &&
      !isWillyEnrollmentMethod(request.method) &&
      !isWillyHostedSetupMethod(request.method) &&
      isWillyIntegrationAction(request.method) &&
      willyAuthority(actor, request.method)
    try {
      return await invokeGuardedUnary(runtime, orchestrationRouting, admission, context)
    } finally {
      if (taintResult) {
        noteAssistantOutsideRead(request, context)
      }
    }
  })
}

async function invokeGuardedUnary(
  runtime: OrcaRuntimeService,
  orchestrationRouting: OrchestrationDispatchRouting,
  { request, method, params, caller }: AdmittedUnaryCall,
  context: RpcContext
): Promise<unknown> {
  const held = await holdForOwner(request, context, runtimeAskAnnouncer(runtime))
  if (held) {
    return 'ranForOwner' in held ? held.ranForOwner : held
  }
  // Runtime test fakes may omit client-hosted browser routing.
  const clientHostedBrowser = await (runtime.routeClientHostedBrowserRpc?.(
    request.method,
    params,
    context.caller
  ) ?? { handled: false as const })
  if (clientHostedBrowser.handled) {
    recordRuntimeFeatureInteraction(
      runtime,
      request.method,
      clientHostedBrowser.result,
      undefined,
      request.params
    )
    return clientHostedBrowser.result
  }
  const desktopBrowser = await (runtime.routeDesktopBrowserBridgeRpc?.(
    request.method,
    params,
    context
  ) ?? { handled: false as const })
  if (desktopBrowser.handled) {
    return desktopBrowser.result
  }

  const { compatibility, legacyCoordinator } = await orchestrationRouting.resolveLegacy(
    request,
    params,
    caller,
    context.signal
  )
  if (compatibility.handled) {
    return compatibility.result
  }
  const effectiveParams = compatibility.params ?? params
  // Before this Orca's receipts: the server that owns the worker keeps the receipt, under the caller's scoped key.
  const remote = await orchestrationRouting.routeRemoteOwned(
    method,
    request,
    effectiveParams,
    context
  )
  if (remote.handled) {
    recordRuntimeFeatureInteraction(
      runtime,
      request.method,
      remote.result,
      undefined,
      request.params
    )
    return remote.result
  }
  const result = await orchestrationRouting.runWithMutationReceipt(
    request,
    effectiveParams,
    context,
    legacyCoordinator,
    (callerFingerprint, mutation) => {
      assertWillyAuthorityCurrent(forkCallerOf(context))
      const legacyCoordinatorRunId = legacyCoordinator?.revalidate()
      return runWithActiveRpcCaller(
        context.caller,
        () =>
          method.handler(effectiveParams, {
            ...context,
            authenticatedCallerFingerprint:
              mutation?.identity.callerFingerprint ?? callerFingerprint,
            recordMutationReceipt: mutation?.recordReceipt,
            markWorkerDoneMutationEffectFree: mutation?.markWorkerDoneEffectFree,
            markMutationEffectPossible: mutation?.markEffectPossible,
            checkpointMutationReceipt: mutation?.checkpointReceipt,
            pendingMutationCheckpoint: mutation?.pendingCheckpoint,
            orchestrationMutation: mutation?.identity,
            replayedMutationReceipt: mutation?.replayedReceipt,
            legacyCoordinatorRunId,
            legacyCoordinatorAuthority: legacyCoordinator?.authority,
            revalidateLegacyCoordinator: legacyCoordinator?.revalidate,
            orchestrationCompatibilityCallerAuthority:
              compatibility.orchestrationCompatibilityCallerAuthority,
            orchestrationCompatibilityEvidence: request.orchestrationCompatibilityEvidence
          }),
        request.orchestrationCompatibilityEvidence?.agentSessionId,
        context.deviceSelf?.clientInstanceId()
      )
    }
  )
  if (request.method.startsWith('orchestration.')) {
    queueMicrotask(() => {
      void runtime.refreshAgentSenderAssociations?.().catch((error) => {
        console.warn('[runtime] Sender identity publication failed', error)
      })
    })
  }
  recordRuntimeFeatureInteraction(runtime, request.method, result, undefined, request.params)
  return result
}
