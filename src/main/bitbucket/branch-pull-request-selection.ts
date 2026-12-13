import { selectBranchReview } from '../source-control/branch-review-selection'
import { mapBitbucketPullRequestState, type RawBitbucketPullRequest } from './pull-request-mappers'

export const BRANCH_PULL_REQUEST_PAGE_SIZE = 10
export const ALL_PULL_REQUEST_STATES = ['OPEN', 'MERGED', 'DECLINED', 'SUPERSEDED'] as const

function escapeBitbucketQueryString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function stateFilter(states: readonly string[]): string {
  return states.length === 1
    ? `state = "${states[0]}"`
    : `(${states.map((state) => `state = "${state}"`).join(' OR ')})`
}

export function buildBitbucketBranchPullRequestQuery(
  branchName: string,
  states: readonly string[]
): string {
  return [
    `source.branch.name = "${escapeBitbucketQueryString(branchName)}"`,
    stateFilter(states)
  ].join(' AND ')
}

function isActiveBitbucketPullRequest(raw: RawBitbucketPullRequest): boolean {
  return mapBitbucketPullRequestState(raw.state) === 'open'
}

/** Open PRs win; a full mixed-state page cannot prove no older open PR exists, so ask for one. */
export function selectBitbucketBranchPullRequest(
  listPage: (states: readonly string[], pageSize: number) => Promise<RawBitbucketPullRequest[]>
): Promise<RawBitbucketPullRequest | null> {
  return selectBranchReview({
    readRecent: () => listPage(ALL_PULL_REQUEST_STATES, BRANCH_PULL_REQUEST_PAGE_SIZE),
    readActive: async () => (await listPage(['OPEN'], 1))[0] ?? null,
    isActive: isActiveBitbucketPullRequest,
    pageSize: BRANCH_PULL_REQUEST_PAGE_SIZE
  })
}
