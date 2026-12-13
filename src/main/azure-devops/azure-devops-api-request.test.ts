import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { readRemoteUrlMock } = vi.hoisted(() => ({
  readRemoteUrlMock: vi.fn()
}))

vi.mock('../git/remotes/remote-url-probe', () => ({
  readRemoteUrl: readRemoteUrlMock,
  isTransientGitProbeError: () => false
}))
vi.mock('../source-control/repo-default-branch', () => ({
  shouldHideNonOpenReviewOnDefaultBranch: async () => false
}))

import { _resetAzureDevOpsApiVersionCache } from './azure-devops-api-request'
import { getAzureDevOpsAuthStatus, getAzureDevOpsPullRequestForBranch } from './client'
import {
  createAzureDevOpsPullRequest,
  isAzureDevOpsReviewCreationAuthenticated
} from './pull-request-creation'
import { _resetAzureDevOpsRepoRefCache, parseAzureDevOpsRepoRef } from './repository-ref'

type CapturedRequest = {
  url: string
  method: string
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
      method: init?.method ?? 'GET',
      authorization: headers.get('authorization')
    })
    return handler(url, init)
  })
  return requests
}

describe('Azure DevOps credential isolation (C26)', () => {
  beforeEach(() => {
    readRemoteUrlMock.mockReset()
    _resetAzureDevOpsRepoRefCache()
    _resetAzureDevOpsApiVersionCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('does not send PAT or Bearer tokens to arbitrary http(s) /_git/ remotes when ORCA_AZURE_DEVOPS_API_BASE_URL is unset', async () => {
    for (const [envKey, envValue] of [
      ['ORCA_AZURE_DEVOPS_TOKEN', 'test-ado-pat'],
      ['ORCA_AZURE_DEVOPS_ACCESS_TOKEN', 'test-ado-bearer']
    ] as const) {
      for (const remoteUrl of [
        'http://untrusted.example/proj/_git/repo',
        'https://untrusted.example/proj/_git/repo'
      ]) {
        vi.unstubAllEnvs()
        vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', '')
        vi.stubEnv('ORCA_AZURE_DEVOPS_TOKEN', '')
        vi.stubEnv('ORCA_AZURE_DEVOPS_PAT', '')
        vi.stubEnv('ORCA_AZURE_DEVOPS_ACCESS_TOKEN', '')
        vi.stubEnv(envKey, envValue)
        _resetAzureDevOpsRepoRefCache()
        readRemoteUrlMock.mockResolvedValue(remoteUrl)
        const requests = captureRequests(() => Response.json({ value: [] }))

        await getAzureDevOpsPullRequestForBranch('/repo', 'main')

        expect(requests.length).toBeGreaterThan(0)
        for (const req of requests) {
          expect(req.authorization).toBeNull()
        }

        requests.length = 0
        const created = await createAzureDevOpsPullRequest(
          '/repo',
          { provider: 'azure-devops', base: 'main', head: 'feat/x', title: 'Test' },
          'local'
        )
        expect(created).toMatchObject({ ok: false, code: 'auth_required', reason: 'auth_required' })
        expect(requests).toEqual([])
      }
    }
  })

  it('upgrades *.visualstudio.com remotes to https:// and rejects nested subdomains', () => {
    expect(parseAzureDevOpsRepoRef('http://myorg.visualstudio.com/proj/_git/repo')).toEqual({
      host: 'myorg.visualstudio.com',
      organization: 'myorg',
      project: 'proj',
      repository: 'repo',
      apiBaseUrl: 'https://myorg.visualstudio.com/proj',
      webBaseUrl: 'https://myorg.visualstudio.com/proj/_git/repo'
    })
    expect(parseAzureDevOpsRepoRef('https://evil.sub.visualstudio.com/proj/_git/repo')).toBeNull()
  })

  it('preserves Cloud authentication without API base URL and self-hosted collection-ancestor and proxy overrides', async () => {
    vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', '')
    vi.stubEnv('ORCA_AZURE_DEVOPS_TOKEN', 'cloud-pat')
    vi.stubEnv('ORCA_AZURE_DEVOPS_PAT', '')
    vi.stubEnv('ORCA_AZURE_DEVOPS_ACCESS_TOKEN', '')
    const expectedBasic = `Basic ${Buffer.from(':cloud-pat').toString('base64')}`

    // Official Cloud HTTPS and SSH remotes
    for (const remoteUrl of [
      'https://dev.azure.com/org/proj/_git/repo',
      'git@ssh.dev.azure.com:v3/org/proj/repo',
      'https://myorg.visualstudio.com/proj/_git/repo',
      'myorg@vs-ssh.visualstudio.com:v3/myorg/proj/repo'
    ]) {
      _resetAzureDevOpsRepoRefCache()
      readRemoteUrlMock.mockResolvedValue(remoteUrl)
      const requests = captureRequests(() => Response.json({ value: [] }))

      await getAzureDevOpsPullRequestForBranch('/repo', 'main')

      expect(requests.length).toBeGreaterThan(0)
      expect(requests.every((r) => r.authorization === expectedBasic)).toBe(true)
      expect(requests.every((r) => r.url.startsWith('https://'))).toBe(true)
    }

    // STA-3494 same-origin collection-ancestor project-path resolution
    _resetAzureDevOpsRepoRefCache()
    vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', 'https://tfs.corp.example/DefaultCollection')
    readRemoteUrlMock.mockResolvedValue(
      'https://tfs.corp.example/DefaultCollection/MyProject/_git/MyRepo'
    )
    let requests = captureRequests(() => Response.json({ value: [] }))
    await getAzureDevOpsPullRequestForBranch('/repo', 'main')
    expect(requests[0]?.url).toContain(
      'https://tfs.corp.example/DefaultCollection/MyProject/_apis/git/repositories/MyRepo'
    )
    expect(requests.every((r) => r.authorization === expectedBasic)).toBe(true)

    // Cross-origin proxy override
    _resetAzureDevOpsRepoRefCache()
    vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', 'https://proxy.corp.example/org/proj')
    readRemoteUrlMock.mockResolvedValue('https://tfs.internal/org/proj/_git/repo')
    requests = captureRequests(() => Response.json({ value: [] }))
    await getAzureDevOpsPullRequestForBranch('/repo', 'main')
    expect(requests[0]?.url).toContain(
      'https://proxy.corp.example/org/proj/_apis/git/repositories/'
    )
    expect(requests.every((r) => r.authorization === expectedBasic)).toBe(true)
  })
})

describe('Azure DevOps auth status and base URL validation (R7b)', () => {
  beforeEach(() => {
    readRemoteUrlMock.mockReset()
    _resetAzureDevOpsRepoRefCache()
    _resetAzureDevOpsApiVersionCache()
    vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', '')
    vi.stubEnv('ORCA_AZURE_DEVOPS_TOKEN', '')
    vi.stubEnv('ORCA_AZURE_DEVOPS_PAT', '')
    vi.stubEnv('ORCA_AZURE_DEVOPS_ACCESS_TOKEN', '')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('refuses to probe and reports unauthenticated when token is paired with non-loopback http or invalid base URL', async () => {
    vi.stubEnv('ORCA_AZURE_DEVOPS_TOKEN', 'test-ado-pat')

    for (const baseUrl of ['http://untrusted.example/org', 'not-a-url']) {
      vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', baseUrl)
      const requests = captureRequests(() =>
        Response.json({ authenticatedUser: { providerDisplayName: 'Spoof' } })
      )

      await expect(getAzureDevOpsAuthStatus()).resolves.toEqual({
        configured: true,
        authenticated: false,
        account: null,
        baseUrl,
        tokenConfigured: true
      })
      expect(isAzureDevOpsReviewCreationAuthenticated()).toBe(false)
      expect(requests).toEqual([])
    }

    vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', 'not-a-url')
    readRemoteUrlMock.mockResolvedValue('https://tfs.corp.example/org/proj/_git/repo')
    const createRequests = captureRequests(() => Response.json({}))
    await expect(
      createAzureDevOpsPullRequest(
        '/repo',
        { provider: 'azure-devops', base: 'main', head: 'feat/x', title: 'Test' },
        'local'
      )
    ).resolves.toMatchObject({ ok: false, code: 'auth_required', reason: 'auth_required' })
    expect(createRequests).toEqual([])
  })

  it('does not report authenticated when unauthenticated connectionData omits authenticatedUser', async () => {
    vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', 'https://tfs.corp.example/DefaultCollection')

    for (const body of [{}, { authenticatedUser: null }]) {
      captureRequests(() => Response.json(body))
      await expect(getAzureDevOpsAuthStatus()).resolves.toEqual({
        configured: true,
        authenticated: false,
        account: null,
        baseUrl: 'https://tfs.corp.example/DefaultCollection',
        tokenConfigured: false
      })
    }

    captureRequests(() => Response.json({ authenticatedUser: { providerDisplayName: 'Jane' } }))
    await expect(getAzureDevOpsAuthStatus()).resolves.toEqual({
      configured: true,
      authenticated: true,
      account: 'Jane',
      baseUrl: 'https://tfs.corp.example/DefaultCollection',
      tokenConfigured: false
    })
  })

  it('preserves Cloud token auth without base URL and valid https/loopback probes', async () => {
    vi.stubEnv('ORCA_AZURE_DEVOPS_TOKEN', 'test-ado-pat')
    expect(isAzureDevOpsReviewCreationAuthenticated()).toBe(true)

    for (const baseUrl of ['https://tfs.corp.example/org', 'http://127.0.0.1:8080/org']) {
      vi.stubEnv('ORCA_AZURE_DEVOPS_API_BASE_URL', baseUrl)
      const requests = captureRequests(() =>
        Response.json({ authenticatedUser: { providerDisplayName: 'Jane' } })
      )

      await expect(getAzureDevOpsAuthStatus()).resolves.toEqual({
        configured: true,
        authenticated: true,
        account: 'Jane',
        baseUrl,
        tokenConfigured: true
      })
      expect(isAzureDevOpsReviewCreationAuthenticated()).toBe(true)
      expect(requests).toHaveLength(1)
      expect(requests[0]?.authorization).toMatch(/^Basic /)
    }
  })
})
