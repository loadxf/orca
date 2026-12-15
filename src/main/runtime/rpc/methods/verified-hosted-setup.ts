import { randomUUID } from 'node:crypto'
import {
  willyHostedSetupArgs,
  type WillyHostedSetupMethod
} from '../../../../shared/fork-assistant/willy-hosted-setup'
import {
  willyAuthority,
  willyEffectGuard,
  willyProviderCompletion
} from '../../../fork-assistant/willy-owner-authority'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { InvalidArgumentError, type RpcContext } from '../core'
import { localEnrollmentOwner, trustedEnrollmentBrowser } from './verified-enrollment'
import type { HostedSetupOutcome, ProviderBrowserCheck } from '../../provider-browser-check'

type Flow = {
  method: WillyHostedSetupMethod
  owner: string
  state: 'waiting' | HostedSetupOutcome
}

const LIVE_MS = 10 * 60_000
const flows = new WeakMap<RpcContext['runtime'], Map<string, Flow>>()

export function startVerifiedHostedSetup(
  context: RpcContext,
  method: WillyHostedSetupMethod,
  params: unknown,
  run: (effect: ProviderBrowserCheck) => Promise<HostedSetupOutcome>
) {
  const actor = forkCallerOf(context)
  const proof = willyAuthority(actor, method)
  const args = willyHostedSetupArgs(method, params)
  const owner = localEnrollmentOwner(context, method)
  if (!owner || !proof || proof.grantId || !args) {
    throw new InvalidArgumentError(
      'This hosted setup requires a verified direct request and the host browser.'
    )
  }
  const open = trustedEnrollmentBrowser()
  const current = willyEffectGuard(actor, method, args)
  if (!current) {
    throw new InvalidArgumentError('The verified hosted setup request ended.')
  }
  current()
  const settled = willyProviderCompletion(actor, method)
  const signal = AbortSignal.timeout(LIVE_MS)
  const beforeEffect = () => {
    signal.throwIfAborted()
    current()
  }
  const entries = flows.get(context.runtime) ?? new Map<string, Flow>()
  flows.set(context.runtime, entries)
  const flowId = randomUUID()
  const flow: Flow = { method, owner, state: 'waiting' }
  entries.set(flowId, flow)
  void Promise.resolve()
    .then(async () => {
      let state: HostedSetupOutcome
      try {
        state = await run({ beforeEffect, open, signal })
      } catch {
        state = signal.aborted ? 'expired' : 'failed'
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
        await settled(result, providerOutcome)
      } finally {
        flow.state = state
        setTimeout(() => entries.delete(flowId), 60_000).unref()
      }
    })
    .catch(() => console.warn('[provider enrollment] Could not record the hosted setup outcome.'))
  return { flowId, state: 'waiting' as const }
}

export function verifiedHostedSetupStatus(context: RpcContext, flowId: string) {
  const flow = flows.get(context.runtime)?.get(flowId)
  if (!flow) {
    return undefined
  }
  if (localEnrollmentOwner(context, flow.method) !== flow.owner) {
    throw new InvalidArgumentError('This hosted setup does not belong to this session.')
  }
  return { flowId, state: flow.state }
}
