import { setTimeout as pause } from 'node:timers/promises'

export type ProviderEnrollmentEffect = {
  signal: AbortSignal
  beforeEffect: () => void
}

export type ProviderBrowserCheck = ProviderEnrollmentEffect & {
  open: (url: string) => Promise<void>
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
  read: () => Promise<HostedSetupOutcome | undefined>
): Promise<HostedSetupOutcome> {
  while (true) {
    effect.beforeEffect()
    const result = await read()
    if (result) {
      return result
    }
    await pause(2_000, undefined, { signal: effect.signal, ref: false })
  }
}
