import { createHash, randomUUID } from 'node:crypto'
import type { ForkCaller } from '../fork-bots/fork-caller'
import { getActiveForkStore } from '../fork-store/fork-store'
import { assistantBotId } from './assistant-mark'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { willyDelegation, willyGrantAction, type WillyGrant } from './willy-delegation'
import { WillyAuditEntry } from '../../shared/fork-assistant/willy-delegation-scope'
import {
  isWillyIntegrationAction,
  willyBusinessRoute,
  willyIntegrationArgs
} from './willy-business-routes'
import { isWillyArtifactAction } from './willy-artifact-action'
import { isWillyProviderCheck } from './willy-provider-check'
import type { ProviderCheckOutcome } from '../../shared/rpc-contract/provider-check-params'
import { isWillyEnrollmentMethod } from '../../shared/fork-assistant/willy-provider-enrollment'
import { isWillyHostedSetupMethod } from '../../shared/fork-assistant/willy-hosted-setup'
import type { ProviderAccountReconciliation } from '../../shared/fork-assistant/provider-account-reconciliation'
import { permitsWillyOrdinaryOperation } from './willy-ordinary-operations'
import { runWithWillyBusinessEffect } from './willy-effect-context'
import { willyEffectDigest } from './willy-effect-digest'
import { isWillyExactBusinessMethod } from '../../shared/fork-assistant/willy-exact-business-methods'

const AUDIT = 'assistant.ownerAction'

type VerifiedRequest = {
  requestId: string
  current: () => boolean
  claimEffect?: (effect: string) => boolean
}

type Admission = {
  request: VerifiedRequest
  method: string
  grantId: string | null
  originSessionId?: string
  effect?: string
  ordinary?: true
  use?: () => boolean
  grantExpiresAt?: number
  grantRevocation?: AbortSignal
}

const admissions = new WeakMap<ForkCaller, Admission>()

function admittedEffect(method: string, params: unknown): string | undefined {
  const exact =
    willyIntegrationArgs(method, params) ??
    (permitsWillyOrdinaryOperation(method, params) ? params : undefined)
  return exact === undefined ? undefined : willyEffectDigest(method, exact)
}

export function bindWillyOwnerRequest(
  caller: ForkCaller,
  method: string,
  params: unknown,
  request: VerifiedRequest
): void {
  if (
    caller.kind === 'bot' &&
    !caller.agent &&
    caller.botId === WILLY_BOT_ID &&
    assistantBotId() === WILLY_BOT_ID &&
    willyBusinessRoute(method, params)
  ) {
    const ordinary =
      permitsWillyOrdinaryOperation(method, params) &&
      willyIntegrationArgs(method, params) === undefined
    admissions.set(caller, {
      method,
      request,
      grantId: null,
      originSessionId: caller.sessionId,
      effect: admittedEffect(method, params),
      ...(ordinary ? { ordinary: true } : {})
    })
  }
}

export function willyAuthority(caller: ForkCaller, method?: string): Admission | undefined {
  const admission = admissions.get(caller)
  if (
    admission &&
    (method === undefined || admission.method === method) &&
    admission.request.current() &&
    assistantBotId() === WILLY_BOT_ID
  ) {
    return admission
  }
  return undefined
}

export function bindWillyDelegate(
  caller: ForkCaller,
  method: string,
  params: unknown,
  grant: WillyGrant,
  current: () => boolean
): void {
  if (caller.kind !== 'bot') {
    return
  }
  const action = willyGrantAction(grant, caller, method, params)
  if (!action) {
    return
  }
  admissions.set(caller, {
    method,
    request: {
      requestId: grant.requestId,
      current: () => willyDelegation()?.current(grant) === true && current()
    },
    grantId: grant.id,
    originSessionId: grant.originSessionId,
    grantExpiresAt: grant.expiresAt,
    grantRevocation: willyDelegation()?.revocationSignal(grant),
    effect: admittedEffect(method, params),
    ...(isWillyExactBusinessMethod(method) ? { ordinary: true } : {}),
    use: () => willyDelegation()?.consume(grant, action) === true
  })
}

export function assertWillyAuthorityCurrent(caller: ForkCaller): void {
  if (admissions.has(caller) && !willyAuthority(caller)) {
    throw new Error('assistant_authority_expired: the verified request is no longer current.')
  }
}

export function claimWillyExternalEffect(
  caller: ForkCaller,
  method: string,
  effect: unknown
): void {
  assertWillyAuthorityCurrent(caller)
  const admission = willyAuthority(caller, method)
  if (!admission) {
    throw new Error('assistant_authority_expired: this effect requires a verified request.')
  }
  const digest = willyEffectDigest(method, effect)
  if (admission.effect !== digest) {
    throw new Error('assistant_authority_mismatch: the effect differs from the admitted request.')
  }
  if (!admission.grantId) {
    if (!admission.request.claimEffect?.(digest)) {
      throw new Error(
        'assistant_authority_replay: that effect was already attempted in this request.'
      )
    }
  }
}

export function willyEffectGuard(caller: ForkCaller, method: string, effect: unknown) {
  assertWillyAuthorityCurrent(caller)
  if (!willyAuthority(caller, method)) {
    return undefined
  }
  let invoked = false
  return () => {
    assertWillyAuthorityCurrent(caller)
    if (!invoked) {
      claimWillyExternalEffect(caller, method, effect)
      invoked = true
    }
  }
}

function auditEvent(caller: Extract<ForkCaller, { kind: 'bot' }>, admission: Admission) {
  return {
    at: Date.now(),
    request: createHash('sha256').update(admission.request.requestId).digest('hex'),
    actor: caller.botId,
    actorSessionId: caller.sessionId,
    actorKind: caller.agent ? 'worker' : 'bot',
    command: admission.method,
    grantId: admission.grantId
  }
}

export function willyProviderCompletion(caller: ForkCaller, method: string) {
  const admission = willyAuthority(caller, method)
  if (
    !admission ||
    (admission.grantId && !isWillyEnrollmentMethod(method) && !isWillyHostedSetupMethod(method)) ||
    caller.kind !== 'bot'
  ) {
    throw new Error('A provider check requires Willy’s verified local owner request.')
  }
  return recordCompletion(caller, admission)
}

export function willyDeferredBusinessCompletion(
  caller: ForkCaller,
  method: 'bots.tidyUp.now' | 'bots.composio.add' | 'bots.fork.startStatusSweep'
) {
  const admission = willyAuthority(caller, method)
  return admission && caller.kind === 'bot' ? recordCompletion(caller, admission) : undefined
}

function recordCompletion(caller: Extract<ForkCaller, { kind: 'bot' }>, admission: Admission) {
  const event = auditEvent(caller, admission)
  const store = getActiveForkStore()
  return async (
    result: 'succeeded' | 'failed' | 'pending' | 'declined',
    providerOutcome?: ProviderCheckOutcome,
    reconciliation?: ProviderAccountReconciliation
  ) => {
    store.write(AUDIT, randomUUID(), {
      ...event,
      at: Date.now(),
      result,
      providerOutcome,
      reconciliation
    })
    await store.flush()
  }
}

function actionResult(method: string, value: unknown): 'pending' | 'succeeded' | 'failed' {
  if (isWillyProviderCheck(method)) {
    return 'pending'
  }
  if (typeof value !== 'object' || value === null) {
    return 'succeeded'
  }
  if (
    ((method === 'bots.composio.add' || method === 'bots.tidyUp.now') &&
      'state' in value &&
      value.state === 'pending') ||
    (method === 'bots.fork.startStatusSweep' && 'status' in value && value.status === 'running')
  ) {
    return 'pending'
  }
  if (isWillyHostedSetupMethod(method)) {
    const view = 'value' in value ? value.value : value
    if (typeof view === 'object' && view && 'state' in view && view.state === 'waiting') {
      return 'pending'
    }
  }
  if (isWillyEnrollmentMethod(method) && 'state' in value) {
    if (value.state === 'starting' || value.state === 'waiting' || value.state === 'pending') {
      return 'pending'
    }
    if (value.state === 'failed') {
      return 'failed'
    }
  }
  if (method === 'orcaAccount.signIn.start' && 'phase' in value) {
    return value.phase === 'failed' || value.phase === 'cancelled' ? 'failed' : 'pending'
  }
  if (method === 'orchestration.workerStart' && 'state' in value) {
    return value.state === 'failed' || value.state === 'outcome_unknown' ? 'failed' : 'succeeded'
  }
  if (isWillyArtifactAction(method) && 'status' in value) {
    return value.status === 'ok' ? 'succeeded' : 'failed'
  }
  if (isWillyIntegrationAction(method) && 'ok' in value && value.ok === false) {
    return 'failed'
  }
  return 'succeeded'
}

export async function auditWillyAction<T>(
  caller: ForkCaller,
  invoke: () => Promise<T>
): Promise<T> {
  const admission = admissions.get(caller)
  if (!admission || caller.kind !== 'bot') {
    return invoke()
  }
  const store = getActiveForkStore()
  const id = randomUUID()
  const event = auditEvent(caller, admission)
  store.write(AUDIT, id, { ...event, result: 'started' })
  await store.flush()
  let result: 'pending' | 'succeeded' | 'failed' = 'failed'
  try {
    assertWillyAuthorityCurrent(caller)
    if (admission.use && !admission.use()) {
      throw new Error(
        'assistant_delegation_refused: that grant action was already used or revoked.'
      )
    }
    const value = admission.ordinary
      ? await invokeOrdinaryEffect(caller, admission, invoke)
      : await invoke()
    result = actionResult(admission.method, value)
    return value
  } finally {
    store.write(AUDIT, id, { ...event, result })
    await store.flush()
  }
}

function invokeOrdinaryEffect<T>(
  caller: ForkCaller,
  admission: Admission,
  invoke: () => Promise<T>
): Promise<T> {
  if (
    !admission.grantId &&
    (!admission.effect || !admission.request.claimEffect?.(admission.effect))
  ) {
    throw new Error(
      'assistant_authority_replay: that operation was already attempted in this request.'
    )
  }
  return runWithWillyBusinessEffect(() => assertWillyAuthorityCurrent(caller), invoke)
}

export function readWillyAudit() {
  return getActiveForkStore()
    .list(AUDIT)
    .flatMap(({ key, value }) => {
      const entry = WillyAuditEntry.safeParse(value)
      return entry.success ? [{ ...entry.data, id: key }] : []
    })
    .sort((a, b) => b.at - a.at)
}
