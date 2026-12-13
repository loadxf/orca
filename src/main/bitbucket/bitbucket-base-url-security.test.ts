import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BitbucketStoredMetadata, BitbucketStoredSecret } from './credential-store'

const {
  saveCredentialMock,
  hasStoredMock,
  getStoredMetadataMock,
  loadStoredCredentialMock,
  getStoredErrorMock
} = vi.hoisted(() => ({
  saveCredentialMock: vi.fn(),
  hasStoredMock: vi.fn(),
  getStoredMetadataMock: vi.fn(),
  loadStoredCredentialMock: vi.fn(),
  getStoredErrorMock: vi.fn()
}))

vi.mock('./credential-store', () => ({
  saveBitbucketCredential: saveCredentialMock,
  clearStoredBitbucketCredential: vi.fn(),
  hasStoredBitbucketCredential: hasStoredMock,
  getStoredBitbucketMetadata: getStoredMetadataMock,
  getBitbucketCredentialProtection: vi.fn(async () => null),
  loadStoredBitbucketCredential: loadStoredCredentialMock,
  getStoredBitbucketCredentialError: getStoredErrorMock
}))
vi.mock('./repository-ref', () => ({
  getBitbucketRepoRef: async () => ({ workspace: 'ws', repoSlug: 'repo' })
}))
vi.mock('../source-control/repo-default-branch', () => ({
  shouldHideNonOpenReviewOnDefaultBranch: async () => false
}))

import { authHeaders } from './bitbucket-auth-config'
import {
  getBitbucketAuthStatus,
  getBitbucketPullRequestForBranch,
  getBitbucketPullRequestForBranchOrThrow
} from './client'
import { connectBitbucket } from './credential-connection'
import {
  createBitbucketPullRequest,
  isBitbucketReviewCreationAuthenticated
} from './pull-request-creation'
import { fetchBitbucketUserResult } from './user-request'

type CapturedRequest = {
  url: string
  authorization: string | null
}

function captureRequests(
  handler: (url: URL, init?: RequestInit) => Response | Promise<Response>
): CapturedRequest[] {
  const requests: CapturedRequest[] = []
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input)
    const headers = new Headers(init?.headers)
    requests.push({
      url: url.toString(),
      authorization: headers.get('authorization')
    })
    return handler(url, init)
  })
  return requests
}

function clearBitbucketEnv(): void {
  vi.stubEnv('ORCA_BITBUCKET_API_BASE_URL', '')
  vi.stubEnv('ORCA_BITBUCKET_ACCESS_TOKEN', '')
  vi.stubEnv('ORCA_BITBUCKET_EMAIL', '')
  vi.stubEnv('ORCA_BITBUCKET_API_TOKEN', '')
}

describe('Bitbucket base URL credential security (R7a)', () => {
  beforeEach(() => {
    clearBitbucketEnv()
    saveCredentialMock.mockReset()
    hasStoredMock.mockReset()
    getStoredMetadataMock.mockReset()
    loadStoredCredentialMock.mockReset()
    getStoredErrorMock.mockReset()
    hasStoredMock.mockResolvedValue(false)
    getStoredMetadataMock.mockResolvedValue(null)
    loadStoredCredentialMock.mockResolvedValue({ metadata: null, secret: null })
    getStoredErrorMock.mockReturnValue(null)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('refuses to generate auth headers or transmit credentials to non-loopback http base URLs', async () => {
    const insecureTokenConfig = {
      baseUrl: 'http://untrusted.example/2.0',
      accessToken: 'secret-bearer',
      email: null,
      apiToken: null
    }
    const insecureBasicConfig = {
      baseUrl: 'http://untrusted.example/2.0',
      accessToken: null,
      email: 'dev@example.com',
      apiToken: 'secret-api-token'
    }

    expect(authHeaders(insecureTokenConfig)).toEqual({})
    expect(authHeaders(insecureBasicConfig)).toEqual({})

    const requests = captureRequests(() => Response.json({ username: 'spoof' }))
    const userResult = await fetchBitbucketUserResult(insecureTokenConfig)
    expect(userResult.ok).toBe(false)
    if (!userResult.ok) {
      expect(userResult.reason).not.toBe('unreachable')
    }
    expect(requests).toEqual([])
  })

  it('rejects non-loopback http base URL in connectBitbucket without probing or saving', async () => {
    const requests = captureRequests(() => Response.json({ username: 'dev' }))

    const result = await connectBitbucket({
      authMode: 'token',
      accessToken: 'secret-bearer',
      baseUrl: 'http://untrusted.example/2.0'
    })

    expect(result.ok).toBe(false)
    expect(requests).toEqual([])
    expect(saveCredentialMock).not.toHaveBeenCalled()
  })

  it('blocks env-configured non-loopback http across auth status, PR reads, and PR creation', async () => {
    vi.stubEnv('ORCA_BITBUCKET_ACCESS_TOKEN', 'secret-bearer')
    vi.stubEnv('ORCA_BITBUCKET_API_BASE_URL', 'http://untrusted.example/2.0')
    const requests = captureRequests(() => Response.json({ values: [], username: 'dev' }))

    await expect(getBitbucketAuthStatus()).resolves.toEqual({
      configured: true,
      authenticated: false,
      account: null
    })
    await expect(getBitbucketPullRequestForBranch('/repo', 'feat/x')).resolves.toBeNull()
    await expect(getBitbucketPullRequestForBranchOrThrow('/repo', 'feat/x')).rejects.toThrow()
    await expect(isBitbucketReviewCreationAuthenticated()).resolves.toBe(false)
    await expect(
      createBitbucketPullRequest(
        '/repo',
        { provider: 'bitbucket', base: 'main', head: 'feat/x', title: 'Test' },
        'local'
      )
    ).resolves.toMatchObject({ ok: false, code: 'auth_required', reason: 'auth_required' })
    expect(requests).toEqual([])
  })

  it('reports stored credentials unauthenticated when overridden or stored with non-loopback http', async () => {
    const storedMeta: BitbucketStoredMetadata = {
      version: 1,
      authMode: 'token',
      email: null,
      baseUrl: 'http://untrusted.example/2.0',
      account: 'dev',
      updatedAt: '2026-03-01T00:00:00Z'
    }
    const storedSecret: BitbucketStoredSecret = {
      authMode: 'token',
      accessToken: 'stored-secret',
      apiToken: null,
      email: null,
      baseUrl: 'http://untrusted.example/2.0'
    }
    hasStoredMock.mockResolvedValue(true)
    getStoredMetadataMock.mockResolvedValue(storedMeta)
    loadStoredCredentialMock.mockResolvedValue({ metadata: storedMeta, secret: null })
    const requests = captureRequests(() => Response.json({ username: 'dev' }))

    await expect(getBitbucketAuthStatus()).resolves.toEqual({
      configured: true,
      authenticated: false,
      account: 'dev'
    })
    await expect(isBitbucketReviewCreationAuthenticated()).resolves.toBe(false)

    loadStoredCredentialMock.mockResolvedValue({ metadata: storedMeta, secret: storedSecret })
    await expect(getBitbucketAuthStatus()).resolves.toEqual({
      configured: true,
      authenticated: false,
      account: 'dev'
    })
    expect(requests).toEqual([])
  })

  it('preserves https and loopback http credentials and unreachable-host tolerance', async () => {
    for (const baseUrl of [
      'https://api.bitbucket.org/2.0',
      'https://bitbucket.corp.example/2.0',
      'http://localhost:7990/2.0',
      'http://127.0.0.1:7990/2.0',
      'http://[::1]:7990/2.0'
    ]) {
      vi.stubEnv('ORCA_BITBUCKET_ACCESS_TOKEN', 'valid-token')
      vi.stubEnv('ORCA_BITBUCKET_API_BASE_URL', baseUrl)
      const requests = captureRequests(() => Response.json({ username: 'octo' }))

      await expect(getBitbucketAuthStatus()).resolves.toEqual({
        configured: true,
        authenticated: true,
        account: 'octo'
      })
      await expect(isBitbucketReviewCreationAuthenticated()).resolves.toBe(true)
      expect(requests).toHaveLength(1)
      expect(requests[0]?.authorization).toBe('Bearer valid-token')
    }

    vi.stubEnv('ORCA_BITBUCKET_ACCESS_TOKEN', 'valid-token')
    vi.stubEnv('ORCA_BITBUCKET_API_BASE_URL', 'https://api.bitbucket.org/2.0')
    vi.stubGlobal('fetch', async () => {
      throw new Error('network down')
    })
    await expect(getBitbucketAuthStatus()).resolves.toEqual({
      configured: true,
      authenticated: true,
      account: null
    })
  })
})
