import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RawBitbucketPullRequest } from './pull-request-mappers'

const { hideDefaultBranchMock } = vi.hoisted(() => ({
  hideDefaultBranchMock: vi.fn()
}))

vi.mock('./repository-ref', () => ({
  getBitbucketRepoRef: async () => ({ workspace: 'ws', repoSlug: 'repo' })
}))
vi.mock('../source-control/repo-default-branch', () => ({
  shouldHideNonOpenReviewOnDefaultBranch: hideDefaultBranchMock
}))

import { getBitbucketPullRequestForBranch, getBitbucketPullRequestForBranchOrThrow } from './client'

function pr(id: number, state: string, draft = false): RawBitbucketPullRequest {
  return {
    id,
    title: `PR ${id}`,
    state,
    draft,
    updated_on: '2026-03-02T00:00:00Z',
    links: { html: { href: `https://bitbucket.org/ws/repo/pull-requests/${id}` } }
  }
}

describe('getBitbucketPullRequestForBranch selection (C28)', () => {
  beforeEach(() => {
    vi.stubEnv('ORCA_BITBUCKET_ACCESS_TOKEN', 'test-token')
    hideDefaultBranchMock.mockReset()
    hideDefaultBranchMock.mockResolvedValue(false)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('prefers an active OPEN PR over a more recently updated MERGED PR on the same branch', async () => {
    const requestedUrls: URL[] = []
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(input)
      requestedUrls.push(url)
      const pagelen = Number(url.searchParams.get('pagelen') ?? '1')
      const allValues = [pr(10, 'MERGED'), pr(25, 'OPEN')]
      return Response.json({ values: allValues.slice(0, pagelen) })
    })

    await expect(getBitbucketPullRequestForBranch('/repo', 'feature/x')).resolves.toMatchObject({
      number: 25,
      state: 'open'
    })
    expect(requestedUrls).toHaveLength(1)
    expect(Number(requestedUrls[0]?.searchParams.get('pagelen'))).toBeGreaterThan(1)
  })

  it('does not let a recently updated DECLINED PR on the default branch hide an active OPEN draft PR', async () => {
    hideDefaultBranchMock.mockImplementation(async ({ state }) => state === 'closed')
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(input)
      const pagelen = Number(url.searchParams.get('pagelen') ?? '1')
      const allValues = [pr(10, 'DECLINED'), pr(25, 'OPEN', true)]
      return Response.json({ values: allValues.slice(0, pagelen) })
    })

    await expect(getBitbucketPullRequestForBranch('/repo', 'main')).resolves.toMatchObject({
      number: 25,
      state: 'draft'
    })
  })

  it('falls back to querying state=OPEN when a full mixed-state page contains only terminal PRs', async () => {
    const stateQueries: string[][] = []
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(input)
      const states = url.searchParams.getAll('state')
      stateQueries.push(states)
      if (states.length === 1 && states[0] === 'OPEN') {
        return Response.json({ values: [pr(25, 'OPEN')] })
      }
      const pagelen = Number(url.searchParams.get('pagelen') ?? '1')
      return Response.json({
        values: Array.from({ length: pagelen }, (_, idx) => pr(100 + idx, 'MERGED'))
      })
    })

    await expect(getBitbucketPullRequestForBranch('/repo', 'feature/x')).resolves.toMatchObject({
      number: 25,
      state: 'open'
    })
    expect(stateQueries).toEqual([['OPEN', 'MERGED', 'DECLINED', 'SUPERSEDED'], ['OPEN']])
  })

  it('preserves implicit merged suppression, linked PR lookup, 404 fallback, and throwOnFailure', async () => {
    const requests: string[] = []
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(input)
      requests.push(url.pathname)
      if (url.pathname.endsWith('/pullrequests/99')) {
        return new Response('not found', { status: 404 })
      }
      if (url.pathname.endsWith('/pullrequests/10')) {
        return Response.json(pr(10, 'MERGED'))
      }
      if (url.pathname.endsWith('/pullrequests')) {
        return Response.json({ values: [pr(10, 'MERGED')] })
      }
      return new Response('err', { status: 500 })
    })

    // Implicit merged PR without an open PR stays suppressed (does not block Create PR).
    await expect(getBitbucketPullRequestForBranch('/repo', 'feature/x')).resolves.toBeNull()
    expect(requests).toHaveLength(1)

    // Explicit linked PR returns merged PR directly.
    await expect(getBitbucketPullRequestForBranch('/repo', 'feature/x', 10)).resolves.toMatchObject(
      { number: 10, state: 'merged' }
    )

    // Linked PR 404 falls through to branch lookup.
    await expect(getBitbucketPullRequestForBranch('/repo', 'feature/x', 99)).resolves.toBeNull()

    // Strict throwOnFailure still surfaces HTTP errors.
    vi.stubGlobal('fetch', async () => new Response('server error', { status: 500 }))
    await expect(getBitbucketPullRequestForBranchOrThrow('/repo', 'feature/x')).rejects.toThrow(
      'HTTP 500'
    )
  })
})
