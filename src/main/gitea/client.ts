import {
  deriveGiteaCommitStatus,
  mapGiteaPullRequest,
  mapGiteaPullRequestState,
  type GiteaPullRequestInfo,
  type RawGiteaCombinedStatus,
  type RawGiteaPullRequest
} from './pull-request-mappers'
import { shouldHideMergedImplicitReview } from '../source-control/branch-review-selection'
import { shouldHideNonOpenReviewOnDefaultBranch } from '../source-control/repo-default-branch'
import { readCurrentReviewHead } from '../source-control/review-current-head'
import { getGiteaRepoRef, type GiteaRepoRef } from './repository-ref'
import { invalidateGiteaPullRequestScan, scanGiteaPullRequests } from './pull-request-scan-cache'
import {
  getHostedReviewLocalGitOptions,
  type HostedReviewExecutionOptions,
  type HostedReviewLocalGitOptions
} from '../source-control/hosted-review-git-options'
import {
  getGiteaAuthConfig,
  parseTrustedGiteaBaseUrl,
  requestGiteaJson,
  requestGiteaJsonAtBase,
  resolveGiteaApiBaseUrl
} from './gitea-api-request'

export { normalizeGiteaApiBaseUrl } from './gitea-api-request'

// Forgejo may spend several seconds loading reviewers for one pulls page.
const PULL_REQUEST_LIST_TIMEOUT_MS = 15_000
const PULL_REQUEST_PAGE_LIMIT = 50
const MAX_PULL_REQUEST_PAGES = 5
const PULL_REQUEST_SCAN_WINDOW_LIMIT = PULL_REQUEST_PAGE_LIMIT * MAX_PULL_REQUEST_PAGES

export type GiteaBranchLookupOptions = HostedReviewExecutionOptions & {
  // The inspected checkout HEAD scopes implicit merged-PR visibility.
  currentHeadOid?: string | null
}

export type GiteaAuthStatus = {
  configured: boolean
  authenticated: boolean
  account: string | null
  baseUrl: string | null
  tokenConfigured: boolean
}

function encodedRepoPath(repo: GiteaRepoRef): string {
  return `${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`
}

function giteaPullRequestScanKey(
  repo: GiteaRepoRef,
  state: 'all' | 'open' = 'all',
  throwOnFailure = false
): string {
  const base = `${resolveGiteaApiBaseUrl(repo)}/${encodedRepoPath(repo)}`
  const stateKey = state === 'open' ? `${base}::open` : base
  return throwOnFailure ? `${stateKey}::strict` : stateKey
}

/** Invalidate after creation so card refreshes cannot reuse a cached miss. */
export function invalidateGiteaPullRequestScanForRepo(repo: GiteaRepoRef): void {
  invalidateGiteaPullRequestScan(giteaPullRequestScanKey(repo, 'all', false))
  invalidateGiteaPullRequestScan(giteaPullRequestScanKey(repo, 'all', true))
  invalidateGiteaPullRequestScan(giteaPullRequestScanKey(repo, 'open', false))
  invalidateGiteaPullRequestScan(giteaPullRequestScanKey(repo, 'open', true))
}

async function getCommitStatus(
  repo: GiteaRepoRef,
  headSha: string | undefined
): Promise<ReturnType<typeof deriveGiteaCommitStatus>> {
  if (!headSha) {
    return 'neutral'
  }
  const data = await requestGiteaJson<RawGiteaCombinedStatus>(
    repo,
    `/repos/${encodedRepoPath(repo)}/commits/${encodeURIComponent(headSha)}/status`
  )
  return deriveGiteaCommitStatus(data)
}

async function normalizePullRequest(
  repo: GiteaRepoRef,
  raw: RawGiteaPullRequest
): Promise<GiteaPullRequestInfo | null> {
  const status = await getCommitStatus(repo, raw.head?.sha?.trim())
  return mapGiteaPullRequest(raw, status)
}

function matchesBranch(raw: RawGiteaPullRequest, branchName: string): boolean {
  const ref = raw.head?.ref?.trim()
  if (ref === branchName) {
    return true
  }
  const label = raw.head?.label?.trim()
  return label === branchName || label?.endsWith(`:${branchName}`) === true
}

function isActiveGiteaPullRequest(raw: RawGiteaPullRequest): boolean {
  const state = mapGiteaPullRequestState(raw)
  return state === 'open' || state === 'draft'
}

async function isStaleMergedPullRequest(args: {
  raw: RawGiteaPullRequest
  linkedPRNumber: number | null | undefined
  repoPath: string
  connectionId?: string | null
  localGitOptions: HostedReviewLocalGitOptions
  currentHeadOid?: string | null
}): Promise<boolean> {
  const state = mapGiteaPullRequestState(args.raw)
  const isExplicitLink =
    typeof args.linkedPRNumber === 'number' && args.raw.number === args.linkedPRNumber
  if (state !== 'merged' || isExplicitLink) {
    return false
  }
  const currentHead =
    args.currentHeadOid?.trim() ||
    (await readCurrentReviewHead(args.repoPath, args.connectionId, args.localGitOptions))
  // An unreadable HEAD proves nothing; keep the merged PR rather than report no review.
  if (!currentHead) {
    return false
  }
  return shouldHideMergedImplicitReview(
    state,
    null,
    args.raw.head?.sha?.trim() || null,
    currentHead
  )
}

export async function getGiteaAuthStatus(): Promise<GiteaAuthStatus> {
  const config = getGiteaAuthConfig()
  const tokenConfigured = config.token !== null
  if (!config.apiBaseUrl && !tokenConfigured) {
    return {
      configured: false,
      authenticated: false,
      account: null,
      baseUrl: null,
      tokenConfigured: false
    }
  }
  if (!config.apiBaseUrl) {
    return {
      configured: true,
      authenticated: false,
      account: null,
      baseUrl: null,
      tokenConfigured
    }
  }

  if (!tokenConfigured) {
    const version = await requestGiteaJsonAtBase<{ version?: string }>(
      config.apiBaseUrl,
      '/version',
      { timeoutMs: 4000 }
    )
    return {
      configured: version !== null,
      authenticated: false,
      account: null,
      baseUrl: config.apiBaseUrl,
      tokenConfigured
    }
  }

  if (!parseTrustedGiteaBaseUrl(config.apiBaseUrl)) {
    return {
      configured: true,
      authenticated: false,
      account: null,
      baseUrl: config.apiBaseUrl,
      tokenConfigured
    }
  }

  const user = await requestGiteaJsonAtBase<{
    login?: string | null
    username?: string | null
    full_name?: string | null
  }>(config.apiBaseUrl, '/user', { timeoutMs: 4000 })
  return {
    configured: true,
    authenticated: user !== null,
    account: user?.login ?? user?.username ?? user?.full_name ?? null,
    baseUrl: config.apiBaseUrl,
    tokenConfigured
  }
}

export async function getGiteaPullRequest(
  repoPath: string,
  prNumber: number,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<GiteaPullRequestInfo | null> {
  const repo = await getGiteaRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return null
  }
  const raw = await requestGiteaJson<RawGiteaPullRequest>(
    repo,
    `/repos/${encodedRepoPath(repo)}/pulls/${encodeURIComponent(String(prNumber))}`
  )
  return raw ? normalizePullRequest(repo, raw) : null
}

export async function getGiteaPullRequestForBranch(
  repoPath: string,
  branch: string,
  linkedPRNumber?: number | null,
  connectionId?: string | null,
  options: GiteaBranchLookupOptions = {},
  throwOnFailure = false
): Promise<GiteaPullRequestInfo | null> {
  const branchName = branch.replace(/^refs\/heads\//, '')
  if (!branchName && linkedPRNumber == null) {
    return null
  }

  const repo = await getGiteaRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return null
  }

  if (branchName) {
    const scanPullRequests = (state: 'all' | 'open') =>
      scanGiteaPullRequests(
        // Strict scans must not inherit an empty result produced by a failed lenient scan.
        giteaPullRequestScanKey(repo, state, throwOnFailure),
        (page) =>
          requestGiteaJson<RawGiteaPullRequest[]>(
            repo,
            `/repos/${encodedRepoPath(repo)}/pulls`,
            {
              searchParams: {
                state,
                sort: 'recentupdate',
                page,
                limit: PULL_REQUEST_PAGE_LIMIT
              },
              timeoutMs: PULL_REQUEST_LIST_TIMEOUT_MS
            },
            throwOnFailure
          ),
        PULL_REQUEST_PAGE_LIMIT,
        MAX_PULL_REQUEST_PAGES
      )
    const allPullRequests = await scanPullRequests('all')
    const matchingAll = allPullRequests.filter((item) => matchesBranch(item, branchName))
    let raw = matchingAll.find(isActiveGiteaPullRequest) ?? null
    if (!raw && allPullRequests.length >= PULL_REQUEST_SCAN_WINDOW_LIMIT) {
      const openPullRequests = await scanPullRequests('open')
      raw =
        openPullRequests.find(
          (item) => matchesBranch(item, branchName) && isActiveGiteaPullRequest(item)
        ) ?? null
    }
    raw ??= matchingAll[0] ?? null
    if (raw) {
      const localGitOptions = getHostedReviewLocalGitOptions(options)
      const hideOnDefaultBranch = await shouldHideNonOpenReviewOnDefaultBranch({
        state: mapGiteaPullRequestState(raw),
        reviewNumber: raw.number ?? null,
        linkedReviewNumber: linkedPRNumber,
        branchName,
        repoPath,
        connectionId,
        localGitOptions
      })
      if (
        !hideOnDefaultBranch &&
        !(await isStaleMergedPullRequest({
          raw,
          linkedPRNumber,
          repoPath,
          connectionId,
          localGitOptions,
          currentHeadOid: options.currentHeadOid
        }))
      ) {
        return normalizePullRequest(repo, raw)
      }
    }
  }

  if (typeof linkedPRNumber !== 'number') {
    return null
  }
  const raw = await requestGiteaJson<RawGiteaPullRequest>(
    repo,
    `/repos/${encodedRepoPath(repo)}/pulls/${encodeURIComponent(String(linkedPRNumber))}`,
    { allowNotFound: true },
    throwOnFailure
  )
  return raw ? normalizePullRequest(repo, raw) : null
}

/** Surface lookup failures as unavailable rather than a false missing review. */
export function getGiteaPullRequestForBranchOrThrow(
  repoPath: string,
  branch: string,
  linkedPRNumber?: number | null,
  connectionId?: string | null,
  options: GiteaBranchLookupOptions = {}
): Promise<GiteaPullRequestInfo | null> {
  return getGiteaPullRequestForBranch(repoPath, branch, linkedPRNumber, connectionId, options, true)
}

export async function getGiteaRepoSlug(
  repoPath: string,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<GiteaRepoRef | null> {
  return getGiteaRepoRef(repoPath, connectionId, getHostedReviewLocalGitOptions(options))
}
