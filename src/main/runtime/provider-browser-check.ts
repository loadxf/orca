import { setTimeout as pause } from 'node:timers/promises'
import type { ProviderAccountReconciliation } from '../../shared/fork-assistant/provider-account-reconciliation'

export type ProviderAccountObservation = Pick<
  ProviderAccountReconciliation,
  'credential' | 'actual' | 'connectionId'
>

export type ProviderEnrollmentEffect = {
  signal: AbortSignal
  beforeEffect: () => void
  observeAccount?: (evidence: ProviderAccountObservation) => void
  providerStarted?: () => void
  checkAtCutoff?: (read: () => Promise<ProviderAccountObservation | undefined>) => void
}

export type ProviderBrowserCheck = ProviderEnrollmentEffect & {
  open: (url: string) => Promise<void>
  observationSignal?: AbortSignal
  observeLateReturn?: () => void
}

export type HostedSetupOutcome =
  | 'connected'
  | 'provider_approval_required'
  | 'linked_without_install'
  | 'declined'
  | 'expired'
  | 'failed'

export async function waitForHostedProvider(
  effect: ProviderBrowserCheck,
  read: (observationOnly: boolean) => Promise<HostedSetupOutcome | undefined>
): Promise<HostedSetupOutcome> {
  const signal = effect.observationSignal ?? effect.signal
  while (true) {
    signal.throwIfAborted()
    let observationOnly = false
    try {
      effect.beforeEffect()
    } catch (error) {
      if (!effect.observationSignal) {
        throw error
      }
      observationOnly = true
    }
    const result = await read(observationOnly)
    if (result) {
      return result
    }
    await pause(2_000, undefined, { signal, ref: false })
  }
}
