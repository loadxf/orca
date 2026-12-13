import { cancelUnreadResponseBody } from '../lib/unread-response-body'
import type { GiteaRepoRef } from './repository-ref'

const REQUEST_TIMEOUT_MS = 5000
const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

export type GiteaAuthConfig = {
  apiBaseUrl: string | null
  token: string | null
}

export type GiteaRequestOptions = {
  searchParams?: Record<string, string | number>
  timeoutMs?: number
  // Why: only a single-resource fetch may read 404 as "absent". See requestGiteaJsonAtBase.
  allowNotFound?: boolean
}

function envValue(name: string): string | null {
  const value = process.env[name]?.trim() ?? ''
  return value.length > 0 ? value : null
}

export function normalizeGiteaApiBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  return /\/api\/v1$/i.test(trimmed) ? trimmed : `${trimmed}/api/v1`
}

function isSecureTokenUrl(url: URL): boolean {
  return (
    url.protocol === 'https:' ||
    (url.protocol === 'http:' && LOOPBACK_HOSTNAMES.has(url.hostname.toLowerCase()))
  )
}

export function parseTrustedGiteaBaseUrl(apiBaseUrl: string | null): URL | null {
  if (!apiBaseUrl) {
    return null
  }
  try {
    const url = new URL(apiBaseUrl)
    return isSecureTokenUrl(url) ? url : null
  } catch {
    return null
  }
}

export function getGiteaAuthConfig(): GiteaAuthConfig {
  const apiBaseUrl = envValue('ORCA_GITEA_API_BASE_URL')
  return {
    apiBaseUrl: apiBaseUrl ? normalizeGiteaApiBaseUrl(apiBaseUrl) : null,
    token: envValue('ORCA_GITEA_TOKEN')
  }
}

export function hasTrustedGiteaTokenConfig(
  config: GiteaAuthConfig = getGiteaAuthConfig()
): boolean {
  return Boolean(config.token && parseTrustedGiteaBaseUrl(config.apiBaseUrl))
}

export function giteaAuthHeadersForUrl(
  config: GiteaAuthConfig,
  targetUrl: URL
): Record<string, string> {
  if (!config.token) {
    return {}
  }
  const trustedBase = parseTrustedGiteaBaseUrl(config.apiBaseUrl)
  if (!trustedBase || !isSecureTokenUrl(targetUrl) || targetUrl.origin !== trustedBase.origin) {
    return {}
  }
  const basePath = trustedBase.pathname.replace(/\/+$/, '')
  const targetPath = targetUrl.pathname.replace(/\/+$/, '')
  if (targetPath !== basePath && !targetPath.startsWith(`${basePath}/`)) {
    return {}
  }
  return { Authorization: `token ${config.token}` }
}

export function resolveGiteaApiBaseUrl(repo: GiteaRepoRef): string {
  return getGiteaAuthConfig().apiBaseUrl ?? repo.apiBaseUrl
}

function apiUrl(
  baseUrl: string,
  path: string,
  searchParams?: GiteaRequestOptions['searchParams']
): URL {
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}${path}`)
  if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      url.searchParams.set(key, String(value))
    }
  }
  return url
}

export async function requestGiteaJsonAtBase<T>(
  baseUrl: string,
  path: string,
  options: GiteaRequestOptions = {},
  // Creation needs transport/auth failures distinguished from confirmed absence.
  throwOnFailure = false
): Promise<T | null> {
  const config = getGiteaAuthConfig()
  try {
    const url = apiUrl(baseUrl, path, options.searchParams)
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...giteaAuthHeadersForUrl(config, url)
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS)
    })
    if (!response.ok) {
      await cancelUnreadResponseBody(response)
      // Why: listing 404s still signal repository or access failures.
      if (throwOnFailure && !(options.allowNotFound && response.status === 404)) {
        throw new Error(`Gitea request failed: HTTP ${response.status}`)
      }
      return null
    }
    return (await response.json()) as T
  } catch (error) {
    if (throwOnFailure) {
      throw error
    }
    return null
  }
}

export function requestGiteaJson<T>(
  repo: GiteaRepoRef,
  path: string,
  options: GiteaRequestOptions = {},
  throwOnFailure = false
): Promise<T | null> {
  return requestGiteaJsonAtBase(resolveGiteaApiBaseUrl(repo), path, options, throwOnFailure)
}
