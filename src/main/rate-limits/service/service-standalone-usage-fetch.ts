import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { disabledUsageSnapshot, providerDisabledUsageSnapshot } from './disabled-usage-snapshot'
import {
  settleSiblingProviderFetch,
  settleSiblingProviderResult,
  type SettledProviderResult
} from './service-sibling-provider-result'

/** Providers read outside the sibling batch, so a slow probe or request never delays it. */
export type StandaloneUsageProvider = 'muse' | 'dsh'

const LOAD_READING: Record<
  StandaloneUsageProvider,
  (signal: AbortSignal) => Promise<ProviderRateLimits>
> = {
  muse: (signal) =>
    import('../providers/muse/muse-usage-fetcher').then(({ fetchMuseRateLimits }) =>
      fetchMuseRateLimits({ signal })
    ),
  dsh: (signal) =>
    import('../providers/dsh/dsh-usage-fetcher').then(({ fetchDshRateLimits }) =>
      fetchDshRateLimits({ signal })
    )
}

function resolveDisabledSnapshot(
  provider: StandaloneUsageProvider,
  previous: ProviderRateLimits | null,
  hasDisabledOverride: boolean
): ProviderRateLimits {
  return hasDisabledOverride
    ? (previous ?? disabledUsageSnapshot(provider))
    : providerDisabledUsageSnapshot(provider)
}

export function resolveStandaloneCycleState(options: {
  provider: StandaloneUsageProvider
  enabledAtStart: boolean
  enabledNow: boolean
  aborted: boolean
  settled: SettledProviderResult
  beforeFetch: ProviderRateLimits | null
  current: ProviderRateLimits | null
  hasDisabledOverride: boolean
  applyStalePolicy: (
    fresh: ProviderRateLimits,
    previous: ProviderRateLimits | null
  ) => ProviderRateLimits
  onSettled: (reading: ProviderRateLimits) => void
}): ProviderRateLimits | null {
  const shouldApply = options.enabledAtStart && options.enabledNow && !options.aborted
  const reading = settleSiblingProviderResult(options.provider, options.settled)
  if (shouldApply) {
    options.onSettled(reading)
  }
  if (!options.enabledNow) {
    return resolveDisabledSnapshot(
      options.provider,
      options.beforeFetch,
      options.hasDisabledOverride
    )
  }
  return shouldApply ? options.applyStalePolicy(reading, options.beforeFetch) : options.current
}

export function startStandaloneUsageFetch(options: {
  provider: StandaloneUsageProvider
  signal: AbortSignal
  enabled: boolean
  previous: ProviderRateLimits | null
  hasDisabledOverride: boolean
  withFetchingStatus: (previous: ProviderRateLimits | null) => ProviderRateLimits
  onBeforeFetch: (beforeFetch: ProviderRateLimits) => void
}): Promise<SettledProviderResult> {
  const beforeFetch = options.enabled
    ? options.withFetchingStatus(options.previous)
    : resolveDisabledSnapshot(options.provider, options.previous, options.hasDisabledOverride)
  if (beforeFetch !== options.previous) {
    options.onBeforeFetch(beforeFetch)
  }
  return settleSiblingProviderFetch(
    options.enabled ? LOAD_READING[options.provider](options.signal) : Promise.resolve(beforeFetch)
  )
}
