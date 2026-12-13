/** Cancelled ShipIt requests block later staging (#14732). Clear shared bundle-cache leftovers only under the install lock, with no other live staging owner or running ShipIt. */
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  link,
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  rm,
  unlink,
  writeFile
} from 'node:fs/promises'
import {
  isProcessAlive,
  macCoordinationRoot
} from '../../../shared/remote-runtime/serve-supervisor/serve-bundle-coordination'
import {
  isShipItRunningForBundleId,
  listProcessCommands
} from '../../../shared/desktop-distribution/macos/shipit-process-listing'
import { LOCAL_BUILD_COMPATIBILITY_CONTRACT } from '../../../shared/remote-runtime/orcad-distribution/local-build-compatibility-contract'
import { recordUpdaterLifecycle } from '../updater-lifecycle-diagnostics'

export type ShipItStagingDeps = {
  bundleId: string
  cacheDir: string
  coordinationDir: string
  pid: number
  isProcessAlive: (pid: number) => boolean
  listProcesses: () => Promise<string | null>
}

export type ShipItStagingResult =
  | { kind: 'clean' }
  | { kind: 'recovered'; removed: string[] }
  | {
      kind: 'skipped'
      reason: 'locked' | 'owner-live' | 'installer-running' | 'installer-unknown'
    }

const SHIPIT_STATE_FILE = 'ShipItState.plist'
const STAGED_UPDATE_PATTERN = /^update\.[A-Za-z0-9]+$/

export const shipItInstallLockPath = (coordinationDir: string): string =>
  join(coordinationDir, 'install.lock')
/** One empty file per process that staged (or is about to stage) an update in the shared cache. */
export const shipItStagingOwnersDir = (coordinationDir: string): string =>
  join(coordinationDir, 'shipit-staging-owners')

const isPidName = (name: string): boolean => /^[1-9]\d*$/.test(name)

async function leftoverNames(cacheDir: string): Promise<string[]> {
  const names = await readdir(cacheDir).catch(() => [])
  return names.filter((name) => name === SHIPIT_STATE_FILE || STAGED_UPDATE_PATTERN.test(name))
}

const hasErrno = (error: unknown, code: string): boolean =>
  error instanceof Error && 'code' in error && error.code === code

function parseLockRecord(raw: string): { pid: number; token: string | null } {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null) {
      const pid = 'pid' in parsed ? Number(parsed.pid) : Number.NaN
      const token =
        'token' in parsed && typeof parsed.token === 'string' && parsed.token.length > 0
          ? parsed.token
          : null
      return { pid, token }
    }
  } catch {
    // Unparseable record has no provable live pid.
  }
  return { pid: Number.NaN, token: null }
}

const isLivePid = (pid: number, check: (pid: number) => boolean): boolean =>
  Number.isSafeInteger(pid) && pid > 0 && check(pid)

async function tryLinkAtomicFile(
  coordinationDir: string,
  targetPath: string,
  payload: string
): Promise<boolean> {
  const tempPath = join(coordinationDir, `.install.lock.tmp.${randomUUID()}`)
  await writeFile(tempPath, payload, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
  try {
    await link(tempPath, targetPath)
    return true
  } catch (error) {
    if (hasErrno(error, 'EEXIST')) {
      return false
    }
    throw error
  } finally {
    await unlink(tempPath).catch(() => undefined)
  }
}

async function readLockSnapshot(
  path: string
): Promise<{ dev: bigint; ino: bigint; raw: string } | null> {
  let handle: Awaited<ReturnType<typeof open>> | null = null
  try {
    handle = await open(path, 'r')
    const [stats, raw] = await Promise.all([
      handle.stat({ bigint: true }),
      handle.readFile({ encoding: 'utf8' })
    ])
    return { dev: stats.dev, ino: stats.ino, raw }
  } catch (error) {
    if (hasErrno(error, 'ENOENT')) {
      return null
    }
    throw error
  } finally {
    await handle?.close().catch(() => undefined)
  }
}

/** Claims reclamation of one stale inode so concurrent reclaimers cannot unlink a live replacement. */
async function tryReclaimStaleLock(
  deps: ShipItStagingDeps,
  lockPath: string,
  stale: { dev: bigint; ino: bigint; raw: string }
): Promise<'reclaimed' | 'contended'> {
  const reclaimPath = join(deps.coordinationDir, `.install.lock.reclaim.${stale.dev}.${stale.ino}`)
  const claimToken = randomUUID()
  const claimPayload = JSON.stringify({ pid: deps.pid, token: claimToken })
  let claimed = false
  for (let attempt = 0; attempt < 2; attempt++) {
    if (await tryLinkAtomicFile(deps.coordinationDir, reclaimPath, claimPayload)) {
      claimed = true
      break
    }
    const existing = await readFile(reclaimPath, 'utf8').catch(() => null)
    if (existing !== null && isLivePid(parseLockRecord(existing).pid, deps.isProcessAlive)) {
      return 'contended'
    }
    await unlink(reclaimPath).catch(() => undefined)
  }
  if (!claimed) {
    return 'contended'
  }
  try {
    const current = await readLockSnapshot(lockPath)
    if (
      current &&
      current.dev === stale.dev &&
      current.ino === stale.ino &&
      current.raw === stale.raw
    ) {
      await unlink(lockPath).catch(() => undefined)
    }
    return 'reclaimed'
  } finally {
    const currentClaim = await readFile(reclaimPath, 'utf8').catch(() => null)
    if (currentClaim && parseLockRecord(currentClaim).token === claimToken) {
      await unlink(reclaimPath).catch(() => undefined)
    }
  }
}

/** Atomic hard-link lock; a dead holder is reclaimed once. Returns null while a live holder has it. */
async function acquireInstallLock(deps: ShipItStagingDeps): Promise<(() => Promise<void>) | null> {
  const path = shipItInstallLockPath(deps.coordinationDir)
  await mkdir(deps.coordinationDir, { recursive: true, mode: 0o700 })
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = randomUUID()
    if (
      await tryLinkAtomicFile(deps.coordinationDir, path, JSON.stringify({ pid: deps.pid, token }))
    ) {
      const owned = await lstat(path, { bigint: true }).catch(() => null)
      return async () => {
        const current = await readLockSnapshot(path).catch(() => null)
        if (
          current &&
          parseLockRecord(current.raw).token === token &&
          (!owned || (current.dev === owned.dev && current.ino === owned.ino))
        ) {
          await unlink(path).catch(() => undefined)
        }
      }
    }
    const snapshot = await readLockSnapshot(path)
    if (!snapshot) {
      continue
    }
    if (isLivePid(parseLockRecord(snapshot.raw).pid, deps.isProcessAlive)) {
      return null
    }
    if ((await tryReclaimStaleLock(deps, path, snapshot)) !== 'reclaimed') {
      return null
    }
  }
  return null
}

async function registerOwner(deps: ShipItStagingDeps): Promise<void> {
  const dir = shipItStagingOwnersDir(deps.coordinationDir)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  await writeFile(join(dir, String(deps.pid)), '')
}

/** Live owners other than this process; records of dead ones are removed on the way. */
async function otherLiveOwners(deps: ShipItStagingDeps): Promise<number[]> {
  const dir = shipItStagingOwnersDir(deps.coordinationDir)
  const live: number[] = []
  for (const name of await readdir(dir).catch(() => [])) {
    const pid = Number(name)
    if (!isPidName(name) || pid === deps.pid) {
      continue
    }
    if (deps.isProcessAlive(pid)) {
      live.push(pid)
    } else {
      await rm(join(dir, name), { force: true })
    }
  }
  return live
}

/** Register this staging owner even when cleanup is skipped, so other Orca processes cannot clear its update. */
export async function prepareShipItStaging(deps: ShipItStagingDeps): Promise<ShipItStagingResult> {
  if ((await leftoverNames(deps.cacheDir)).length === 0) {
    await registerOwner(deps)
    return { kind: 'clean' }
  }
  const release = await acquireInstallLock(deps)
  if (!release) {
    await registerOwner(deps)
    return { kind: 'skipped', reason: 'locked' }
  }
  try {
    const result = await recoverUnderLock(deps)
    await registerOwner(deps)
    return result
  } finally {
    await release()
  }
}

async function recoverUnderLock(deps: ShipItStagingDeps): Promise<ShipItStagingResult> {
  if ((await otherLiveOwners(deps)).length > 0) {
    return { kind: 'skipped', reason: 'owner-live' }
  }
  const listing = await deps.listProcesses()
  if (listing === null) {
    return { kind: 'skipped', reason: 'installer-unknown' }
  }
  // All Orca copies share the bundle cache; other apps' ShipIt processes do not block it.
  if (isShipItRunningForBundleId(listing, deps.bundleId)) {
    return { kind: 'skipped', reason: 'installer-running' }
  }
  // An owner may have registered during the process-list read; recheck.
  if ((await otherLiveOwners(deps)).length > 0) {
    return { kind: 'skipped', reason: 'owner-live' }
  }
  const removed = (await leftoverNames(deps.cacheDir)).sort()
  for (const name of removed) {
    await rm(join(deps.cacheDir, name), { recursive: true, force: true })
  }
  return { kind: 'recovered', removed }
}

/** Packaged macOS only. Recovery failure leaves staging unchanged and never escapes to the caller. */
export function prepareThisProcessShipItStaging(): Promise<void> | null {
  if (process.platform !== 'darwin' || !process.execPath.includes('.app/Contents/MacOS/')) {
    return null
  }
  const home = homedir()
  const bundleId = LOCAL_BUILD_COMPATIBILITY_CONTRACT.appId
  return prepareShipItStaging({
    bundleId,
    cacheDir: join(home, 'Library', 'Caches', `${bundleId}.ShipIt`),
    coordinationDir: join(macCoordinationRoot(home), 'bundle-coordination'),
    pid: process.pid,
    isProcessAlive,
    listProcesses: listProcessCommands
  }).then(
    (result) => {
      if (result.kind !== 'clean') {
        recordUpdaterLifecycle('macos_shipit_leftovers', {
          outcome: result.kind,
          detail: result.kind === 'recovered' ? result.removed.join(', ') : result.reason
        })
      }
    },
    (error: unknown) => {
      recordUpdaterLifecycle(
        'macos_shipit_leftovers',
        { outcome: 'failed', detail: error instanceof Error ? error.name : typeof error },
        { level: 'warn', message: 'Could not check leftover macOS update state' }
      )
    }
  )
}
