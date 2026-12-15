import { randomUUID } from 'node:crypto'
import {
  willyHostedSetupArgs,
  type WillyHostedSetupMethod
} from '../../../../shared/fork-assistant/willy-hosted-setup'
import {
  LOCAL_ACCOUNT_ENROLL,
  LocalAccountEnrollmentParams
} from '../../../../shared/rpc-contract/accounts/local-account-enrollment-params'
import {
  willyAuthority,
  willyEffectGuard,
  willyProviderCompletion
} from '../../../fork-assistant/willy-owner-authority'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { InvalidArgumentError, type RpcContext } from '../core'
import { localEnrollmentOwner, trustedEnrollmentBrowser } from './verified-enrollment'
import type { HostedSetupOutcome, ProviderBrowserCheck } from '../../provider-browser-check'
import { withLocalEnrollmentInteraction } from '../../local-enrollment-interaction'
import { providerReconciliationAudit, reconciliationTarget } from './provider-reconciliation-audit'

type SetupMethod = WillyHostedSetupMethod | typeof LOCAL_ACCOUNT_ENROLL

type Flow = {
  method: SetupMethod
  owner: string
  cancel: () => void
  state: 'waiting' | HostedSetupOutcome
}

const LIVE_MS = 10 * 60_000
const flows = new WeakMap<RpcContext['runtime'], Map<string, Flow>>()

export function startVerifiedHostedSetup(
  context: RpcContext,
  method: SetupMethod,
  params: unknown,
  run: (effect: ProviderBrowserCheck) => Promise<HostedSetupOutcome>
) {
  const actor = forkCallerOf(context)
  const proof = willyAuthority(actor, method)
  const local = method === LOCAL_ACCOUNT_ENROLL
  const args = local
    ? LocalAccountEnrollmentParams.safeParse(params).data
    : willyHostedSetupArgs(method, params)
  const owner = localEnrollmentOwner(context, method)
  if (!owner || !proof || !args) {
    throw new InvalidArgumentError(
      'This setup requires verified authority and a trusted local host.'
    )
  }
  const open = trustedEnrollmentBrowser()
  const current = willyEffectGuard(actor, method, args)
  if (!current) {
    throw new InvalidArgumentError('The verified hosted setup request ended.')
  }
  current()
  const settled = willyProviderCompletion(actor, method)
  const controller = new AbortController()
  const lifetime =
    proof.grantExpiresAt === undefined
      ? LIVE_MS
      : Math.max(0, Math.min(LIVE_MS, proof.grantExpiresAt - Date.now()))
  const signal = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(lifetime),
    ...(proof.grantRevocation ? [proof.grantRevocation] : [])
  ])
  const beforeEffect = () => {
    signal.throwIfAborted()
    current()
  }
  const entries = flows.get(context.runtime) ?? new Map<string, Flow>()
  flows.set(context.runtime, entries)
  const flowId = randomUUID()
  const target = reconciliationTarget(method, args)
  if (proof.grantId && target && !target.intended) {
    throw new InvalidArgumentError('A provider grant must name the intended account.')
  }
  const audit =
    target &&
    providerReconciliationAudit(context.runtime, flowId, target, proof.originSessionId, settled)
  const flow: Flow = {
    method,
    owner,
    cancel: () => controller.abort('cancelled'),
    state: 'waiting'
  }
  entries.set(flowId, flow)
  const recordCutoff = (phase: 'expired' | 'revoked' | 'late_return') => {
    void audit
      ?.record(phase, 'failed', 'expired')
      .catch(() => console.warn('[provider enrollment] Could not record reconciliation.'))
  }
  if (audit && proof.grantExpiresAt !== undefined) {
    const grantDeadline = AbortSignal.timeout(Math.max(0, proof.grantExpiresAt - Date.now()))
    const cutoff = proof.grantRevocation
      ? AbortSignal.any([grantDeadline, proof.grantRevocation])
      : grantDeadline
    cutoff.addEventListener(
      'abort',
      () => {
        if (flow.state === 'waiting') {
          flow.state = 'expired'
        }
        recordCutoff(grantDeadline.aborted ? 'expired' : 'revoked')
      },
      { once: true }
    )
  }
  void Promise.resolve()
    .then(async () => {
      let state: HostedSetupOutcome
      try {
        await audit?.record('started', 'pending')
        beforeEffect()
        const execute = () =>
          run({
            beforeEffect,
            open: (url) => {
              audit?.providerStarted()
              return open(url)
            },
            signal,
            observationSignal: audit ? AbortSignal.timeout(LIVE_MS) : undefined,
            providerStarted: audit?.providerStarted,
            checkAtCutoff: audit?.checkAtCutoff,
            observeAccount:
              audit &&
              ((evidence) => {
                audit.observe(evidence)
                if (signal.aborted) {
                  recordCutoff('late_return')
                }
              }),
            observeLateReturn: audit && (() => recordCutoff('late_return'))
          })
        state = await (local ? withLocalEnrollmentInteraction(execute) : execute())
      } catch {
        state = 'failed'
      }
      if (state === 'failed' && signal.reason === 'cancelled') {
        state = 'declined'
      } else if (
        state === 'failed' &&
        (signal.aborted || (local && !willyAuthority(actor, method)))
      ) {
        state = 'expired'
      }
      const result =
        state === 'connected'
          ? 'succeeded'
          : state === 'provider_approval_required'
            ? 'pending'
            : 'failed'
      const providerOutcome =
        state === 'connected'
          ? 'verified'
          : state === 'declined'
            ? 'denied'
            : state === 'provider_approval_required' || state === 'linked_without_install'
              ? 'returned'
              : state
      try {
        await (audit
          ? audit.record('finished', result, providerOutcome)
          : settled(result, providerOutcome))
      } finally {
        flow.state = state
        setTimeout(() => entries.delete(flowId), 60_000).unref()
      }
    })
    .catch(() => console.warn('[provider enrollment] Could not record the hosted setup outcome.'))
  return { flowId, state: 'waiting' as const }
}

export function verifiedHostedSetupStatus(
  context: RpcContext,
  flowId: string,
  lane: 'local' | 'hosted' = 'hosted',
  cancel = false
) {
  const flow = flows.get(context.runtime)?.get(flowId)
  if (!flow || (flow.method === LOCAL_ACCOUNT_ENROLL) !== (lane === 'local')) {
    return undefined
  }
  if (localEnrollmentOwner(context, flow.method) !== flow.owner) {
    throw new InvalidArgumentError('This hosted setup does not belong to this session.')
  }
  if (cancel && flow.state === 'waiting') {
    flow.cancel()
  }
  return { flowId, state: flow.state }
}
