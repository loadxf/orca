import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RawGiteaPullRequest } from './pull-request-mappers'

const { readRemoteUrlMock, readCurrentHeadMock, hideDefaultBranchMock } = vi.hoisted(() => ({
  readRemoteUrlMock: vi.fn(),
  readCurrentHeadMock: vi.fn(),
  hideDefaultBranchMock: vi.fn()
}))

vi.mock('../git/remotes/remote-url-probe', () => ({
  readRemoteUrl: readRemoteUrlMock,
  isTransientGitProbeError: () => false
}))
vi.mock('../source-control/review-current-head', () => ({
  readCurrentReviewHead: readCurrentHeadMock
}))
vi.mock('../source-control/repo-default-branch', () => ({
  shouldHideNonOpenReviewOnDefaultBranch: hideDefaultBranchMock
}))

import {
  getGiteaAuthStatus,
  getGiteaPullRequestForBranch,
  getGiteaPullRequestForBranchOrThrow,
  invalidateGiteaPullRequestScanForRepo
} from './client'
import { createGiteaPullRequest, isGiteaReviewCreationAuthenticated } from './pull-request-creation'
import { _resetGiteaPullRequestScanCache } from './pull-request-scan-cache'
import { _resetGiteaRepoRefCache, getGiteaRepoRef } from './repository-ref'
import { getForgeProviderById } from '../source-control/forge-provider'

type CapturedRequest = {
  url: string
  method: string
  authorization: string | null
}

function pr(number: number, overrides: Partial<RawGiteaPullRequest> = {}): RawGiteaPullRequest {
  return {
    number,
    title: `PR ${number}`,
    state: 'open',
    merged: false,
    draft: false,
    html_url: `https://gitea.example/org/repo/pulls/${number}`,
    head: { ref: 'feat/x', sha: `sha-${number}` },
    ...overrides
  }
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

describe('Gitea client security (C25) and branch PR selection (C29)', () => {
  beforeEach(() => {
    readRemoteUrlMock.mockReset()
    readCurrentHeadMock.mockReset()
    hideDefaultBranchMock.mockReset()
    readCurrentHeadMock.mockResolvedValue('current-head')
    hideDefaultBranchMock.mockResolvedValue(false)
    _resetGiteaRepoRefCache()
    _resetGiteaPullRequestScanCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  describe('C25: credential isolation', () => {
    it('does not send ORCA_GITEA_TOKEN to arbitrary untrusted http or https remotes when ORCA_GITEA_API_BASE_URL is unset', async () => {
      vi.stubEnv('ORCA_GITEA_TOKEN', 'secret-gitea-token')
      vi.stubEnv('ORCA_GITEA_API_BASE_URL', '')

      for (const remoteUrl of [
        'http://untrusted.example/org/repo.git',
        'https://untrusted.example/org/repo.git'
      ]) {
        _resetGiteaRepoRefCache()
        _resetGiteaPullRequestScanCache()
        readRemoteUrlMock.mockResolvedValue(remoteUrl)
        const requests = captureRequests(() => Response.json([]))

        await getGiteaPullRequestForBranch('/repo', 'main')

        expect(requests.length).toBeGreaterThan(0)
        for (const req of requests) {
          expect(req.authorization).toBeNull()
        }
      }
    })

    it('does not send ORCA_GITEA_TOKEN over plaintext non-loopback http even when configured', async () => {
      vi.stubEnv('ORCA_GITEA_TOKEN', 'secret-gitea-token')
      vi.stubEnv('ORCA_GITEA_API_BASE_URL', 'http://gitea.example')
      readRemoteUrlMock.mockResolvedValue('http://gitea.example/org/repo.git')
      const requests = captureRequests(() => Response.json([]))

      await getGiteaPullRequestForBranch('/repo', 'main')

      expect(requests.length).toBeGreaterThan(0)
      for (const req of requests) {
        expect(req.authorization).toBeNull()
      }
      expect(await getGiteaAuthStatus()).toMatchObject({
        configured: true,
        authenticated: false,
        tokenConfigured: true
      })
      expect(isGiteaReviewCreationAuthenticated()).toBe(false)
    })

    it('reports unauthenticated and refuses PR creation when ORCA_GITEA_TOKEN is set without ORCA_GITEA_API_BASE_URL', async () => {
      vi.stubEnv('ORCA_GITEA_TOKEN', 'secret-gitea-token')
      vi.stubEnv('ORCA_GITEA_API_BASE_URL', '')
      readRemoteUrlMock.mockResolvedValue('http://untrusted.example/org/repo.git')
      const requests = captureRequests(() => Response.json({}))

      expect(await getGiteaAuthStatus()).toEqual({
        configured: true,
        authenticated: false,
        account: null,
        baseUrl: null,
        tokenConfigured: true
      })
      expect(isGiteaReviewCreationAuthenticated()).toBe(false)

      const result = await createGiteaPullRequest(
        '/repo',
        { provider: 'gitea', base: 'main', head: 'feat/x', title: 'Test' },
        'local'
      )
      expect(result).toMatchObject({ ok: false, code: 'auth_required', reason: 'auth_required' })
      expect(requests).toEqual([])
    })

    it('preserves unauthenticated public Gitea/Codeberg reads and authenticated subpath/loopback instances', async () => {
      // Unauthenticated public repo (Codeberg)
      vi.stubEnv('ORCA_GITEA_TOKEN', '')
      vi.stubEnv('ORCA_GITEA_API_BASE_URL', '')
      readRemoteUrlMock.mockResolvedValue('https://codeberg.org/org/repo.git')
      let requests = captureRequests((url) =>
        url.pathname.endsWith('/status')
          ? Response.json({ state: 'success' })
          : Response.json([pr(5, { head: { ref: 'feat/x', sha: 'abc' } })])
      )
      await expect(getGiteaPullRequestForBranch('/repo', 'feat/x')).resolves.toMatchObject({
        number: 5,
        status: 'success'
      })
      expect(requests.every((r) => r.authorization === null)).toBe(true)

      // Authenticated HTTPS subpath mount
      _resetGiteaRepoRefCache()
      _resetGiteaPullRequestScanCache()
      vi.stubEnv('ORCA_GITEA_TOKEN', 'secret-gitea-token')
      vi.stubEnv('ORCA_GITEA_API_BASE_URL', 'https://gitea.corp.example/gitea')
      readRemoteUrlMock.mockResolvedValue('git@gitea.corp.example:org/repo.git')
      requests = captureRequests((url) => {
        if (url.pathname === '/gitea/api/v1/user') {
          return Response.json({ login: 'octocat' })
        }
        if (url.pathname.endsWith('/status')) {
          return Response.json({ state: 'success' })
        }
        return Response.json([pr(7, { head: { ref: 'feat/x', sha: 'def' } })])
      })
      await expect(getGiteaAuthStatus()).resolves.toEqual({
        configured: true,
        authenticated: true,
        account: 'octocat',
        baseUrl: 'https://gitea.corp.example/gitea/api/v1',
        tokenConfigured: true
      })
      await expect(getGiteaPullRequestForBranch('/repo', 'feat/x')).resolves.toMatchObject({
        number: 7,
        status: 'success'
      })
      expect(requests.every((r) => r.authorization === 'token secret-gitea-token')).toBe(true)
      expect(
        requests.every((r) => r.url.startsWith('https://gitea.corp.example/gitea/api/v1/'))
      ).toBe(true)

      // Authenticated loopback HTTP
      _resetGiteaRepoRefCache()
      _resetGiteaPullRequestScanCache()
      vi.stubEnv('ORCA_GITEA_API_BASE_URL', 'http://127.0.0.1:3000')
      readRemoteUrlMock.mockResolvedValue('http://127.0.0.1:3000/org/repo.git')
      requests = captureRequests(() => Response.json([]))
      await getGiteaPullRequestForBranch('/repo', 'feat/x')
      expect(requests[0]?.authorization).toBe('token secret-gitea-token')
    })
  })

  describe('C29: branch PR selection and stale merged PR suppression', () => {
    beforeEach(() => {
      vi.stubEnv('ORCA_GITEA_TOKEN', '')
      vi.stubEnv('ORCA_GITEA_API_BASE_URL', '')
      readRemoteUrlMock.mockResolvedValue('https://gitea.example/org/repo.git')
    })

    it('prefers an open or draft PR over a more recently updated merged or closed PR on the same branch', async () => {
      const requests = captureRequests((url) => {
        if (url.pathname.endsWith('/status')) {
          return Response.json({ state: 'neutral' })
        }
        return Response.json([
          pr(10, { state: 'closed', merged: true, head: { ref: 'feat/x', sha: '1111111' } }),
          pr(20, { state: 'open', merged: false, head: { ref: 'feat/x', sha: '2222222' } })
        ])
      })

      await expect(getGiteaPullRequestForBranch('/repo', 'feat/x')).resolves.toMatchObject({
        number: 20,
        state: 'open'
      })
      expect(requests.filter((r) => r.url.includes('/pulls?'))).toHaveLength(1)
    })

    it('does not let a hidden closed PR on the default branch shadow an active open PR', async () => {
      hideDefaultBranchMock.mockImplementation(async ({ state }) => state === 'closed')
      captureRequests((url) => {
        if (url.pathname.endsWith('/status')) {
          return Response.json({ state: 'neutral' })
        }
        return Response.json([
          pr(10, { state: 'closed', merged: false, head: { ref: 'main', sha: '1111111' } }),
          pr(20, { state: 'open', draft: true, head: { ref: 'main', sha: '2222222' } })
        ])
      })

      await expect(getGiteaPullRequestForBranch('/repo', 'main')).resolves.toMatchObject({
        number: 20,
        state: 'draft'
      })
    })

    it('falls back to scanning state=open when the 250-PR state=all window is full, and invalidates both caches', async () => {
      let openReturn: RawGiteaPullRequest[] = [
        pr(300, { state: 'open', head: { ref: 'feat/old-open', sha: '300sha' } })
      ]
      const statesQueried: string[] = []
      captureRequests((url) => {
        if (url.pathname.endsWith('/status')) {
          return Response.json({ state: 'neutral' })
        }
        const state = url.searchParams.get('state') ?? ''
        const page = Number(url.searchParams.get('page') ?? '1')
        statesQueried.push(`${state}:${page}`)
        if (state === 'all') {
          return Response.json(
            Array.from({ length: 50 }, (_, index) =>
              pr((page - 1) * 50 + index + 1, {
                state: 'closed',
                merged: true,
                head: { ref: `other-${page}-${index}`, sha: 'other' }
              })
            )
          )
        }
        return Response.json(openReturn)
      })

      await expect(getGiteaPullRequestForBranch('/repo', 'feat/old-open')).resolves.toMatchObject({
        number: 300,
        state: 'open'
      })
      expect(statesQueried).toEqual(['all:1', 'all:2', 'all:3', 'all:4', 'all:5', 'open:1'])

      // Invalidation clears both state=all and state=open scan entries.
      const repo = await getGiteaRepoRef('/repo')
      expect(repo).not.toBeNull()
      invalidateGiteaPullRequestScanForRepo(repo!)
      openReturn = [pr(301, { state: 'open', head: { ref: 'feat/old-open', sha: '301sha' } })]
      await expect(getGiteaPullRequestForBranch('/repo', 'feat/old-open')).resolves.toMatchObject({
        number: 301,
        state: 'open'
      })
    })

    it('hides a stale implicit merged PR when HEAD has moved on a reused branch, including via giteaForgeProvider', async () => {
      captureRequests((url) => {
        if (url.pathname.endsWith('/status')) {
          return Response.json({ state: 'neutral' })
        }
        return Response.json([
          pr(10, { state: 'closed', merged: true, head: { ref: 'feat/x', sha: '1111111' } })
        ])
      })

      // Direct call with diverged currentHeadOid
      await expect(
        getGiteaPullRequestForBranchOrThrow('/repo', 'feat/x', null, null, {
          currentHeadOid: '3333333'
        })
      ).resolves.toBeNull()

      // Through giteaForgeProvider.getReviewForBranch forwarding currentHeadOid
      const giteaProvider = getForgeProviderById('gitea')
      await expect(
        giteaProvider.getReviewForBranch({
          repoPath: '/repo',
          executionHostId: 'local',
          branch: 'feat/x',
          currentHeadOid: '3333333'
        })
      ).resolves.toBeNull()

      // Invariants: matching HEAD, unreadable HEAD, and explicitly linked PR remain visible.
      await expect(
        getGiteaPullRequestForBranch('/repo', 'feat/x', null, null, { currentHeadOid: '1111111' })
      ).resolves.toMatchObject({ number: 10, state: 'merged' })

      readCurrentHeadMock.mockResolvedValue(null)
      await expect(getGiteaPullRequestForBranch('/repo', 'feat/x')).resolves.toMatchObject({
        number: 10,
        state: 'merged'
      })

      await expect(
        getGiteaPullRequestForBranch('/repo', 'feat/x', 10, null, { currentHeadOid: '3333333' })
      ).resolves.toMatchObject({ number: 10, state: 'merged' })

      // Different explicitly linked PR still resolves when an unrelated merged PR is stale.
      captureRequests((url) => {
        if (url.pathname.endsWith('/status')) {
          return Response.json({ state: 'neutral' })
        }
        if (url.pathname.endsWith('/pulls/15')) {
          return Response.json(pr(15, { state: 'open', head: { ref: 'other', sha: '15sha' } }))
        }
        return Response.json([
          pr(10, { state: 'closed', merged: true, head: { ref: 'feat/x', sha: '1111111' } })
        ])
      })
      _resetGiteaPullRequestScanCache()
      await expect(
        getGiteaPullRequestForBranch('/repo', 'feat/x', 15, null, { currentHeadOid: '3333333' })
      ).resolves.toMatchObject({ number: 15, state: 'open' })
    })
  })
})
