// Fork rule: every commit on the fork branch since the upstream base names exactly one plan item id.
import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

// Plan ids: F01, B07, B07a, P1, R1a, R2. The subject must end with one of them in brackets.
const ITEM_ID = '[A-Z][0-9]{1,2}[a-z]?'
const TRAILING_ID_RE = new RegExp(`\\[(${ITEM_ID})\\]$`)
const ANY_ID_RE = new RegExp(`\\[${ITEM_ID}\\]`, 'g')

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim()
}

function refExists(ref) {
  try {
    git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])
    return true
  } catch {
    return false
  }
}

function remoteUrl(remote) {
  try {
    return git(['remote', 'get-url', remote])
  } catch {
    return ''
  }
}

const UPSTREAM_REPO = /stablyai\/orca(\.git)?$/i

/** The upstream branch the fork follows: an `upstream` remote's, else a remote of stablyai/orca's.
 *  `main` is the fork's own branch, so a base of `main` checks nothing when run on it. */
export function upstreamBase() {
  const remotes = git(['remote']).split('\n').filter(Boolean)
  const upstream = [
    ...remotes.filter((remote) => remote === 'upstream'),
    ...remotes.filter(
      (remote) => UPSTREAM_REPO.test(remote) || UPSTREAM_REPO.test(remoteUrl(remote))
    )
  ]
  for (const remote of upstream) {
    for (const branch of ['main', 'master']) {
      const ref = `refs/remotes/${remote}/${branch}`
      if (refExists(ref)) {
        return ref
      }
    }
  }
  return null
}

function parseArgs(argv) {
  const options = { base: process.env.ORCA_FORK_BASE ?? null }
  for (const argument of argv) {
    if (argument.startsWith('--base=')) {
      options.base = argument.slice('--base='.length)
    } else {
      throw new Error(
        `Unknown option ${argument}. Use --base=<ref> (default: the upstream branch).`
      )
    }
  }
  options.base ??= upstreamBase()
  if (!options.base) {
    throw new Error(
      'No upstream branch found to check the fork against. Fetch stablyai/orca as a remote named upstream (git remote add upstream https://github.com/stablyai/orca.git && git fetch upstream), or pass --base=<the upstream commit the fork follows>.'
    )
  }
  return options
}

/** Returns the problem with one commit message, or null when it carries exactly one item id. */
export function commitIdProblem(message) {
  const subject = message.split('\n', 1)[0].trim()
  const ids = message.match(ANY_ID_RE) ?? []
  if (ids.length === 0) {
    return 'no item id'
  }
  if (ids.length > 1) {
    return `${ids.length} item ids (${ids.join(' ')}); a commit carries one`
  }
  if (!TRAILING_ID_RE.test(subject)) {
    return `item id ${ids[0]} is not at the end of the subject line`
  }
  return null
}

export function main(argv = process.argv.slice(2)) {
  let base
  try {
    ;({ base } = parseArgs(argv))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return 2
  }
  const mergeBase = git(['merge-base', 'HEAD', base])
  const hashes = git(['rev-list', '--no-merges', '--reverse', `${mergeBase}..HEAD`])
    .split('\n')
    .filter(Boolean)
  const counts = new Map()
  let failures = 0
  for (const hash of hashes) {
    const message = git(['log', '-1', '--format=%B', hash])
    const problem = commitIdProblem(message)
    const subject = message.split('\n', 1)[0]
    if (problem) {
      failures += 1
      console.error(`${hash.slice(0, 11)} ${subject}\n  ${problem}`)
      continue
    }
    const id = subject.match(TRAILING_ID_RE)[1]
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const summary = [...counts].map(([id, count]) => (count > 1 ? `${id}x${count}` : id)).join(' ')
  console.log(
    `${hashes.length} fork commit(s) since ${mergeBase.slice(0, 11)} (${base}); ${failures} without exactly one item id.`
  )
  if (summary) {
    console.log(`Items: ${summary}`)
  }
  return failures === 0 ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
