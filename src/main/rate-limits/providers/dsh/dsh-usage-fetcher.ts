import { getMainHttpClient } from '../../../network/http-client'
import type {
  ProviderRateLimits,
  UsageRateLimitFailureKind
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { hostShellEnvironment } from '../../../runtime/agent-session/environment/structured-agent-shell-environment'
import { classifyThrownUsageRequestError } from '../usage-request-failure-kind'
import {
  dshBalanceRateLimits,
  parseDshApiKeyBalance,
  parseDshPlatformBalance,
  type DshBalance
} from './dsh-balance-response'
import { readDshUsageCredentials, type DshUsageCredential } from './dsh-usage-credentials'

const API_TIMEOUT_MS = 10_000
const API_KEY_BALANCE_URL = 'https://api.deepseek.com/user/balance'
// DSH's own Platform client identity headers; the bundle id is intentionally empty.
const PLATFORM_CLIENT_HEADERS = {
  'x-client-bundle-id': '',
  'x-client-platform': 'web',
  'x-client-version': '0.0.0',
  'x-client-locale': 'en_US',
  'x-client-timezone-offset': '0'
} as const

export type FetchDshRateLimitsOptions = {
  signal?: AbortSignal
  resolveEnvironment?: () => Promise<NodeJS.ProcessEnv>
  now?: () => number
}

function failure(
  status: 'unavailable' | 'error',
  failureKind: UsageRateLimitFailureKind,
  error: string,
  updatedAt: number
): ProviderRateLimits {
  return {
    provider: 'dsh',
    session: null,
    weekly: null,
    updatedAt,
    error,
    status,
    usageMetadata: { source: 'web', attemptedSources: ['web'], failureKind }
  }
}

function balanceRequest(credential: DshUsageCredential): {
  url: string
  headers: Record<string, string>
  parse: (payload: unknown) => DshBalance | null
} {
  return credential.kind === 'account'
    ? {
        url: `${credential.origin}/api/v0/users/get_user_summary`,
        headers: { ...PLATFORM_CLIENT_HEADERS, 'x-dsh-auth-token': credential.token },
        parse: parseDshPlatformBalance
      }
    : {
        url: API_KEY_BALANCE_URL,
        headers: { Authorization: `Bearer ${credential.apiKey}` },
        parse: parseDshApiKeyBalance
      }
}

// Platform rejects a lapsed sign-in with HTTP 401 or business code 40003.
function isRejectedSignIn(status: number, payload: unknown): boolean {
  return (
    status === 401 ||
    status === 403 ||
    (typeof payload === 'object' && payload !== null && 'code' in payload && payload.code === 40003)
  )
}

/** DeepSeek's prepaid balance, read with DSH's sign-in or a DeepSeek API key on this machine. */
export async function fetchDshRateLimits(
  options: FetchDshRateLimitsOptions = {}
): Promise<ProviderRateLimits> {
  const now = options.now ?? Date.now
  try {
    const env = await (options.resolveEnvironment ?? (() => hostShellEnvironment()))()
    const read = await readDshUsageCredentials(env)
    if (read.kind === 'unreadable') {
      return failure(
        'error',
        'unknown',
        'DeepSeek usage is unavailable. Orca could not read the DeepSeek Harness credential file.',
        now()
      )
    }
    if (read.kind === 'missing') {
      return failure(
        'unavailable',
        'missing-credentials',
        'DeepSeek usage is unavailable. Sign in to DeepSeek Harness (`dsh`) or set DEEPSEEK_API_KEY, then refresh usage.',
        now()
      )
    }
    // The account route is DSH's private Platform API; an official API key is the fallback when it fails.
    const [primary, ...fallbacks] = read.credentials
    const first = await fetchBalance(primary, options.signal, now)
    for (const credential of fallbacks) {
      if (first.status === 'ok' || options.signal?.aborted) {
        break
      }
      const reading = await fetchBalance(credential, options.signal, now)
      if (reading.status === 'ok') {
        return reading
      }
    }
    // When every route fails, the sign-in DSH itself uses explains it best.
    return first
  } catch (error) {
    return thrownFailure(error, options.signal, now)
  }
}

async function fetchBalance(
  credential: DshUsageCredential,
  signal: AbortSignal | undefined,
  now: () => number
): Promise<ProviderRateLimits> {
  try {
    const request = balanceRequest(credential)
    const response = await getMainHttpClient().fetch(request.url, {
      headers: { ...request.headers, Accept: 'application/json' },
      redirect: 'error',
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(API_TIMEOUT_MS)])
        : AbortSignal.timeout(API_TIMEOUT_MS)
    })
    const payload: unknown = await response.json().catch(() => null)
    if (isRejectedSignIn(response.status, payload)) {
      // An error, not unavailable: the provider stays listed so its sign-in note shows.
      return failure(
        'error',
        'stale-token',
        credential.kind === 'account'
          ? 'DeepSeek usage is unavailable. Sign in to DeepSeek Harness (`dsh`) again, then refresh usage.'
          : 'DeepSeek usage is unavailable. DeepSeek rejected the API key.',
        now()
      )
    }
    // DeepSeek's edge can answer 202 with an empty body (a bot check); that is a failed request, not a bad reply.
    if (!response.ok || payload === null) {
      return failure(
        'error',
        response.status === 429 ? 'rate-limited' : 'server',
        `DeepSeek balance request failed (HTTP ${response.status}).`,
        now()
      )
    }
    const balance = request.parse(payload)
    if (!balance) {
      return failure(
        'error',
        'parse',
        'DeepSeek usage is unavailable. DeepSeek returned an unrecognized balance response.',
        now()
      )
    }
    return dshBalanceRateLimits(
      balance,
      credential.kind === 'account' ? 'dsh-account' : 'api-key',
      now()
    )
  } catch (error) {
    return thrownFailure(error, signal, now)
  }
}

function thrownFailure(
  error: unknown,
  signal: AbortSignal | undefined,
  now: () => number
): ProviderRateLimits {
  return failure(
    'error',
    classifyThrownUsageRequestError(error),
    signal?.aborted
      ? 'DeepSeek usage refresh was cancelled.'
      : `DeepSeek balance request failed: ${error instanceof Error ? error.message : 'unknown error'}.`,
    now()
  )
}
