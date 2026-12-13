import { describe, expect, it } from 'vitest'
import { createEmptyRateLimitState } from '../../../../../shared/agent-usage/rate-limits/rate-limit-state-factory'
import type {
  ProviderRateLimits,
  RateLimitState
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { resolveOwnerUsageRateLimits } from '../usage/owner-usage-rate-limits'
import { isUsageEmptyState, type UsageProviderSettings } from './status-bar-provider-visibility'

function makeSnapshot(
  provider: ProviderRateLimits['provider'],
  status: ProviderRateLimits['status']
): ProviderRateLimits {
  return {
    provider,
    session: null,
    weekly: null,
    updatedAt: 0,
    error: null,
    status
  }
}

function makeAllUnavailableState(): RateLimitState {
  return createEmptyRateLimitState({
    claude: makeSnapshot('claude', 'unavailable'),
    codex: makeSnapshot('codex', 'unavailable'),
    opencodeGo: makeSnapshot('opencode-go', 'unavailable'),
    kimi: makeSnapshot('kimi', 'unavailable'),
    minimax: makeSnapshot('minimax', 'unavailable'),
    grok: makeSnapshot('grok', 'unavailable'),
    antigravity: makeSnapshot('antigravity', 'unavailable'),
    cursor: makeSnapshot('cursor', 'unavailable'),
    zcode: makeSnapshot('zcode', 'unavailable'),
    muse: makeSnapshot('muse', 'unavailable'),
    dsh: makeSnapshot('dsh', 'unavailable')
  })
}

const EMPTY_SETTINGS: UsageProviderSettings = {
  codexManagedAccounts: [],
  claudeManagedAccounts: [],
  opencodeSessionCookie: '',
  minimaxCookieConfigured: false,
  minimaxApiKeyConfigured: false,
  zcodePlanApiKeyConfigured: false,
  opencodeGoApiKeyConfigured: false,
  grokAuthConfigured: false,
  cursorAuthConfigured: false
}

describe('isUsageEmptyState', () => {
  it('returns true when an older remote host omits optional providers (zcode, muse, dsh) and core providers are unavailable', () => {
    const base = makeAllUnavailableState()
    const olderRemoteRateLimits = makeAllUnavailableState()
    Reflect.deleteProperty(olderRemoteRateLimits, 'zcode')
    Reflect.deleteProperty(olderRemoteRateLimits, 'muse')
    Reflect.deleteProperty(olderRemoteRateLimits, 'dsh')

    const resolved = resolveOwnerUsageRateLimits(createEmptyRateLimitState(), {
      kind: 'remote',
      ownerLabel: 'Server',
      rateLimits: olderRemoteRateLimits
    })

    // Invariant: adoptRemoteRateLimits still normalizes omitted keys to null.
    expect(resolved.zcode).toBeNull()
    expect(resolved.muse).toBeNull()
    expect(resolved.dsh).toBeNull()

    expect(isUsageEmptyState(resolved, EMPTY_SETTINGS)).toBe(true)
    expect(isUsageEmptyState({ ...base, zcode: null }, EMPTY_SETTINGS)).toBe(true)
    expect(isUsageEmptyState({ ...base, muse: null }, EMPTY_SETTINGS)).toBe(true)
    expect(isUsageEmptyState({ ...base, dsh: null }, EMPTY_SETTINGS)).toBe(true)
  })

  it('keeps waiting while optional providers are fetching, core providers are null, or any provider/setting is configured', () => {
    const base = makeAllUnavailableState()

    expect(
      isUsageEmptyState({ ...base, zcode: makeSnapshot('zcode', 'fetching') }, EMPTY_SETTINGS)
    ).toBe(false)
    expect(
      isUsageEmptyState({ ...base, muse: makeSnapshot('muse', 'fetching') }, EMPTY_SETTINGS)
    ).toBe(false)
    expect(
      isUsageEmptyState({ ...base, dsh: makeSnapshot('dsh', 'fetching') }, EMPTY_SETTINGS)
    ).toBe(false)
    expect(
      isUsageEmptyState(
        { ...base, antigravity: makeSnapshot('antigravity', 'fetching') },
        EMPTY_SETTINGS
      )
    ).toBe(false)

    // Local cold start: core provider still null must hold empty CTA off.
    expect(isUsageEmptyState({ ...base, claude: null }, EMPTY_SETTINGS)).toBe(false)
    expect(isUsageEmptyState({ ...base, cursor: null }, EMPTY_SETTINGS)).toBe(false)

    // Unhydrated settings or configured settings/providers must return false.
    expect(isUsageEmptyState(base, null)).toBe(false)
    expect(isUsageEmptyState(base, { ...EMPTY_SETTINGS, zcodePlanApiKeyConfigured: true })).toBe(
      false
    )
    expect(isUsageEmptyState({ ...base, dsh: makeSnapshot('dsh', 'ok') }, EMPTY_SETTINGS)).toBe(
      false
    )
  })
})
