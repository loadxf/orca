import {
  isStreamingMethod,
  type RpcAnyMethodDeclaration,
  type RpcEnvelopeMeta,
  type RpcMethod,
  type RpcRequest,
  type RpcResponse,
  type RpcStreamingMethod
} from './core'
import { guardedRpcCallContext } from './rpc-call-context'
import { successResponse } from './responses/rpc-response'
import { emulatorProbe, emulatorProbeError } from '../../emulator/emulator-probe'
import type { OrcaRuntimeService } from '../orca-runtime'
import { OrchestrationDispatchRouting } from './orchestration/orchestration-dispatch-routing'
import type { RpcDispatchStreamingOptions } from './dispatch/dispatcher-stream-options'
import { mapDispatcherError } from './responses/dispatcher-error-response'
import { createDispatcherStreamingFeatureEmitter } from './dispatch/dispatcher-streaming-feature-emitter'
import { recordRuntimeFeatureInteraction } from './dispatch/runtime-feature-interaction'
import type { RpcCallerScope } from './callers/rpc-caller-scope'
import { admitRpcRequest } from './dispatch/rpc-request-admission-prologue'
import { resolveOrcadFeatureRequirement, rpcMethodFeatureWait } from './startup/orcad-readiness'
import { LazyRpcMethodLoader, type LazyRpcMethodGroup } from './lazy-rpc-method-group'
import { assistantOwnerNeedsApproval } from '../../fork-assistant/assistant-owner-turn'
import { invokeUnary } from './dispatch/invoke-unary'
import { forkCallerOf } from '../../fork-bots/fork-caller'
import { auditWillyAction } from '../../fork-assistant/willy-owner-authority'

export type DispatcherOptions = {
  runtime: OrcaRuntimeService
  methods: readonly RpcAnyMethodDeclaration[]
  /** Optional lazy method groups loaded on first dispatch of a matching method name. */
  lazyGroups?: readonly LazyRpcMethodGroup[]
  /** Pins every call to this scope, for in-process bridges that relay a non-owner caller. */
  callerScope?: RpcCallerScope
}

export class RpcDispatcher {
  private readonly runtime: OrcaRuntimeService
  private readonly lazyLoader: LazyRpcMethodLoader
  private readonly orchestrationRouting: OrchestrationDispatchRouting
  private readonly pinnedCallerScope: RpcCallerScope | undefined

  constructor({ runtime, methods, lazyGroups = [], callerScope }: DispatcherOptions) {
    this.runtime = runtime
    this.pinnedCallerScope = callerScope
    this.lazyLoader = new LazyRpcMethodLoader(methods, lazyGroups)
    this.orchestrationRouting = new OrchestrationDispatchRouting(runtime)
  }

  /** Loads the lazy group serving `methodName`, if any, so a caller can recheck state before dispatching. */
  async ensureMethodLoaded(methodName: string): Promise<void> {
    await this.lazyLoader.ensureMethodLoaded(methodName)
  }

  async dispatch(request: RpcRequest, options?: RpcDispatchStreamingOptions): Promise<RpcResponse> {
    const meta = this.meta()
    const pendingAdmission = this.admit(
      request,
      options,
      meta,
      (method: RpcMethod | RpcStreamingMethod): method is RpcMethod => !isStreamingMethod(method)
    )
    const admission =
      pendingAdmission instanceof Promise ? await pendingAdmission : pendingAdmission
    if ('rejected' in admission) {
      return admission.rejected
    }

    // Only request/response dispatch probes emulator calls; streaming-unary retains its existing behavior.
    const probeEmulator = request.method.startsWith('emulator.')
    if (probeEmulator) {
      emulatorProbe(`rpc ${request.method}`, request.params)
    }
    try {
      const featureWait = rpcMethodFeatureWait(
        resolveOrcadFeatureRequirement(admission.method.requires, admission.params),
        [options?.signal, options?.connectionSignal]
      )
      if (featureWait) {
        await featureWait
      }
      options?.beforeInvoke?.()
      return successResponse(
        request.id,
        meta,
        await invokeUnary(
          this.runtime,
          this.orchestrationRouting,
          this.pinnedCallerScope,
          admission,
          options
        )
      )
    } catch (error) {
      options?.onHandlerError?.(error)
      if (probeEmulator) {
        emulatorProbeError(`rpc ${request.method}`, error, {
          params: request.params
        })
      }
      return mapDispatcherError(request, meta, error)
    }
  }

  async dispatchStreaming(
    rawRequest: RpcRequest,
    reply: (response: string) => void,
    options?: RpcDispatchStreamingOptions
  ): Promise<void> {
    return this.dispatchStreamingObjects(
      rawRequest,
      (response) => reply(JSON.stringify(response)),
      options
    )
  }

  // Transport callbacks must clone or encode synchronously before runtime-owned values change.
  async dispatchStreamingObjects(
    rawRequest: RpcRequest,
    reply: (response: RpcResponse) => void,
    options?: RpcDispatchStreamingOptions
  ): Promise<void> {
    const meta = this.meta()
    const pendingAdmission = this.admit(
      rawRequest,
      options,
      meta,
      (_method: RpcMethod | RpcStreamingMethod): _method is RpcMethod | RpcStreamingMethod => true
    )
    const admission =
      pendingAdmission instanceof Promise ? await pendingAdmission : pendingAdmission
    if ('rejected' in admission) {
      reply(admission.rejected)
      return
    }
    const { method, request, params, caller } = admission
    const featureWait = rpcMethodFeatureWait(
      resolveOrcadFeatureRequirement(method.requires, params),
      [options?.signal, options?.connectionSignal]
    )
    if (featureWait) {
      try {
        await featureWait
      } catch (error) {
        reply(mapDispatcherError(request, meta, error))
        return
      }
    }

    if (!isStreamingMethod(method)) {
      try {
        const result = await invokeUnary(
          this.runtime,
          this.orchestrationRouting,
          this.pinnedCallerScope,
          { method, request, params, caller },
          options
        )
        reply(successResponse(request.id, meta, result))
      } catch (error) {
        reply(mapDispatcherError(request, meta, error))
      }
      return
    }

    const { emit, recordedFeatureInteractions } = createDispatcherStreamingFeatureEmitter(
      this.runtime,
      request,
      meta,
      reply
    )
    try {
      const guarded = guardedRpcCallContext(
        this.runtime,
        request,
        options,
        this.pinnedCallerScope,
        caller,
        params
      )
      const context = guarded instanceof Promise ? await guarded : guarded
      if (assistantOwnerNeedsApproval(context)) {
        throw new Error('This action needs approval in the Orca window.')
      }
      const result = await auditWillyAction(forkCallerOf(context), () =>
        method.handler(params, context, emit)
      )
      recordRuntimeFeatureInteraction(
        this.runtime,
        request.method,
        result,
        recordedFeatureInteractions,
        request.params
      )
    } catch (error) {
      reply(mapDispatcherError(request, meta, error))
    }
  }

  private admit<M extends RpcMethod | RpcStreamingMethod>(
    request: RpcRequest,
    options: RpcDispatchStreamingOptions | undefined,
    meta: RpcEnvelopeMeta,
    isTransportSupported: (method: RpcMethod | RpcStreamingMethod) => method is M
  ) {
    const loadPending = this.lazyLoader.ensureMethodLoaded(request.method)
    const runAdmit = () =>
      admitRpcRequest(
        {
          runtime: this.runtime,
          registry: this.lazyLoader.registry,
          meta,
          pinnedCallerScope: this.pinnedCallerScope
        },
        request,
        options,
        isTransportSupported
      )
    return loadPending ? loadPending.then(runAdmit) : runAdmit()
  }

  private meta(): RpcEnvelopeMeta {
    return { runtimeId: this.runtime.getRuntimeId() }
  }
}
