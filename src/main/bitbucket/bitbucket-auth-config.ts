import { Buffer } from 'node:buffer'
import { isAllowedBitbucketBaseUrl } from '../../shared/rpc-contract/source-control/bitbucket-params'

export const DEFAULT_API_BASE_URL = 'https://api.bitbucket.org/2.0'

export type BitbucketAuthConfig = {
  baseUrl: string
  accessToken: string | null
  email: string | null
  apiToken: string | null
}

export function envValue(name: string): string | null {
  const value = process.env[name]?.trim() ?? ''
  return value.length > 0 ? value : null
}

export function effectiveBitbucketBaseUrl(storedBaseUrl?: string | null): string {
  const stored = storedBaseUrl?.trim() ?? ''
  return envValue('ORCA_BITBUCKET_API_BASE_URL') ?? (stored || DEFAULT_API_BASE_URL)
}

export function getEnvAuthConfig(): BitbucketAuthConfig {
  return {
    baseUrl: effectiveBitbucketBaseUrl(),
    accessToken: envValue('ORCA_BITBUCKET_ACCESS_TOKEN'),
    email: envValue('ORCA_BITBUCKET_EMAIL'),
    apiToken: envValue('ORCA_BITBUCKET_API_TOKEN')
  }
}

export function hasAuth(config: BitbucketAuthConfig): boolean {
  return Boolean(config.accessToken || (config.email && config.apiToken))
}

export function hasAllowedBaseUrl(config: BitbucketAuthConfig): boolean {
  return config.baseUrl.trim().length > 0 && isAllowedBitbucketBaseUrl(config.baseUrl)
}

export function hasAllowedEffectiveBaseUrl(storedBaseUrl?: string | null): boolean {
  const baseUrl = effectiveBitbucketBaseUrl(storedBaseUrl)
  return baseUrl.trim().length > 0 && isAllowedBitbucketBaseUrl(baseUrl)
}

export function hasUsableAuth(config: BitbucketAuthConfig): boolean {
  return hasAuth(config) && hasAllowedBaseUrl(config)
}

export function authHeaders(config: BitbucketAuthConfig): Record<string, string> {
  if (!hasAllowedBaseUrl(config)) {
    return {}
  }
  if (config.accessToken) {
    return { Authorization: `Bearer ${config.accessToken}` }
  }
  if (config.email && config.apiToken) {
    const encoded = Buffer.from(`${config.email}:${config.apiToken}`).toString('base64')
    return { Authorization: `Basic ${encoded}` }
  }
  return {}
}
