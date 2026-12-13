import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  prepareShipItStaging,
  shipItInstallLockPath,
  shipItStagingOwnersDir
} from './shipit-leftover-recovery'

const roots: string[] = []

async function tempRoot(prefix: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), prefix))
  roots.push(root)
  return root
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

describe('prepareShipItStaging install.lock mutual exclusion', () => {
  it('never lets two concurrent processes enter recoverUnderLock simultaneously', async () => {
    for (let round = 0; round < 30; round += 1) {
      const root = await tempRoot(`orca-shipit-race-${round}-`)
      const cacheDir = join(root, 'cache')
      const coordinationDir = join(root, 'coordination')
      await mkdir(cacheDir, { recursive: true })
      await writeFile(join(cacheDir, 'ShipItState.plist'), 'leftover')
      await mkdir(join(cacheDir, 'update.ABC123'), { recursive: true })

      let inCriticalSection = 0
      let maxConcurrent = 0
      const livePids = new Set([1001, 1002])

      const makeDeps = (pid: number) => ({
        bundleId: 'com.stablyai.orca',
        cacheDir,
        coordinationDir,
        pid,
        isProcessAlive: (candidate: number) => livePids.has(candidate),
        listProcesses: async () => {
          inCriticalSection += 1
          maxConcurrent = Math.max(maxConcurrent, inCriticalSection)
          await new Promise((resolve) => setTimeout(resolve, 10))
          inCriticalSection -= 1
          return ''
        }
      })

      const [first, second] = await Promise.all([
        prepareShipItStaging(makeDeps(1001)),
        prepareShipItStaging(makeDeps(1002))
      ])

      expect(maxConcurrent).toBeLessThanOrEqual(1)
      const results = [first, second]
      expect(results.filter((r) => r.kind === 'recovered').length).toBeLessThanOrEqual(1)
      expect(existsSync(join(shipItStagingOwnersDir(coordinationDir), '1001'))).toBe(true)
      expect(existsSync(join(shipItStagingOwnersDir(coordinationDir), '1002'))).toBe(true)
      expect(existsSync(shipItInstallLockPath(coordinationDir))).toBe(false)
      const lockArtifacts = (await readdir(coordinationDir)).filter((name) =>
        name.includes('install.lock')
      )
      expect(lockArtifacts).toEqual([])
    }
  })

  it('deterministically blocks a second process with locked while the first holds install.lock', async () => {
    const root = await tempRoot('orca-shipit-barrier-')
    const cacheDir = join(root, 'cache')
    const coordinationDir = join(root, 'coordination')
    await mkdir(cacheDir, { recursive: true })
    await writeFile(join(cacheDir, 'ShipItState.plist'), 'leftover')

    let enteredResolve!: () => void
    const p1Entered = new Promise<void>((resolve) => {
      enteredResolve = resolve
    })
    let releaseP1!: () => void
    const p1Gate = new Promise<void>((resolve) => {
      releaseP1 = resolve
    })

    let inCriticalSection = 0
    let maxConcurrent = 0
    const livePids = new Set([1001, 1002])

    const p1Promise = prepareShipItStaging({
      bundleId: 'com.stablyai.orca',
      cacheDir,
      coordinationDir,
      pid: 1001,
      isProcessAlive: (pid) => livePids.has(pid),
      listProcesses: async () => {
        inCriticalSection += 1
        maxConcurrent = Math.max(maxConcurrent, inCriticalSection)
        enteredResolve()
        await p1Gate
        inCriticalSection -= 1
        return ''
      }
    })

    await p1Entered
    const lockPayload: unknown = JSON.parse(
      await readFile(shipItInstallLockPath(coordinationDir), 'utf8')
    )
    expect(lockPayload).toMatchObject({ pid: 1001, token: expect.any(String) })

    const p2Result = await prepareShipItStaging({
      bundleId: 'com.stablyai.orca',
      cacheDir,
      coordinationDir,
      pid: 1002,
      isProcessAlive: (pid) => livePids.has(pid),
      listProcesses: async () => {
        inCriticalSection += 1
        maxConcurrent = Math.max(maxConcurrent, inCriticalSection)
        inCriticalSection -= 1
        return ''
      }
    })

    expect(p2Result).toEqual({ kind: 'skipped', reason: 'locked' })
    expect(maxConcurrent).toBe(1)

    releaseP1()
    const p1Result = await p1Promise
    expect(p1Result).toEqual({ kind: 'skipped', reason: 'owner-live' })
    expect(existsSync(shipItInstallLockPath(coordinationDir))).toBe(false)
    const lockArtifacts = (await readdir(coordinationDir)).filter((name) =>
      name.includes('install.lock')
    )
    expect(lockArtifacts).toEqual([])
  })

  it('reclaims a stale dead-PID lock and still maintains mutual exclusion among concurrent reclaimers', async () => {
    for (let round = 0; round < 15; round += 1) {
      const root = await tempRoot(`orca-shipit-stale-${round}-`)
      const cacheDir = join(root, 'cache')
      const coordinationDir = join(root, 'coordination')
      await mkdir(cacheDir, { recursive: true })
      await mkdir(coordinationDir, { recursive: true })
      await writeFile(join(cacheDir, 'ShipItState.plist'), 'leftover')
      await writeFile(shipItInstallLockPath(coordinationDir), JSON.stringify({ pid: 999999 }))

      let inCriticalSection = 0
      let maxConcurrent = 0
      const livePids = new Set([2001, 2002])

      const makeDeps = (pid: number) => ({
        bundleId: 'com.stablyai.orca',
        cacheDir,
        coordinationDir,
        pid,
        isProcessAlive: (candidate: number) => livePids.has(candidate),
        listProcesses: async () => {
          inCriticalSection += 1
          maxConcurrent = Math.max(maxConcurrent, inCriticalSection)
          await new Promise((resolve) => setTimeout(resolve, 10))
          inCriticalSection -= 1
          return ''
        }
      })

      const [first, second] = await Promise.all([
        prepareShipItStaging(makeDeps(2001)),
        prepareShipItStaging(makeDeps(2002))
      ])

      expect(maxConcurrent).toBeLessThanOrEqual(1)
      const results = [first, second]
      expect(results.filter((r) => r.kind === 'recovered').length).toBeLessThanOrEqual(1)
      expect(existsSync(shipItInstallLockPath(coordinationDir))).toBe(false)
      const lockArtifacts = (await readdir(coordinationDir)).filter((name) =>
        name.includes('install.lock')
      )
      expect(lockArtifacts).toEqual([])
    }
  })

  it('publishes complete lock metadata and never unlinks another holder lock on release', async () => {
    const root = await tempRoot('orca-shipit-release-owner-')
    const cacheDir = join(root, 'cache')
    const coordinationDir = join(root, 'coordination')
    await mkdir(cacheDir, { recursive: true })
    await writeFile(join(cacheDir, 'ShipItState.plist'), 'leftover')

    const lockPath = shipItInstallLockPath(coordinationDir)
    let observedLock: unknown = null
    const replacement = JSON.stringify({ pid: 9001, token: 'other-holder-token' })

    const result = await prepareShipItStaging({
      bundleId: 'com.stablyai.orca',
      cacheDir,
      coordinationDir,
      pid: 4001,
      isProcessAlive: (pid) => pid === 4001 || pid === 9001,
      listProcesses: async () => {
        observedLock = JSON.parse(await readFile(lockPath, 'utf8'))
        await rm(lockPath)
        await writeFile(lockPath, replacement)
        return ''
      }
    })

    expect(result).toEqual({ kind: 'recovered', removed: ['ShipItState.plist'] })
    expect(observedLock).toMatchObject({ pid: 4001, token: expect.any(String) })
    await expect(readFile(lockPath, 'utf8')).resolves.toBe(replacement)
  })

  it('reclaims a stale dead-PID lock cleanly for a single caller', async () => {
    const root = await tempRoot('orca-shipit-stale-single-')
    const cacheDir = join(root, 'cache')
    const coordinationDir = join(root, 'coordination')
    await mkdir(cacheDir, { recursive: true })
    await mkdir(coordinationDir, { recursive: true })
    await writeFile(join(cacheDir, 'ShipItState.plist'), 'leftover')
    await writeFile(shipItInstallLockPath(coordinationDir), JSON.stringify({ pid: 999999 }))

    const result = await prepareShipItStaging({
      bundleId: 'com.stablyai.orca',
      cacheDir,
      coordinationDir,
      pid: 2005,
      isProcessAlive: (pid) => pid === 2005,
      listProcesses: async () => ''
    })

    expect(result).toEqual({ kind: 'recovered', removed: ['ShipItState.plist'] })
    expect(existsSync(join(cacheDir, 'ShipItState.plist'))).toBe(false)
    expect(existsSync(shipItInstallLockPath(coordinationDir))).toBe(false)
  })

  it('respects an existing live-PID lock and leaves leftovers untouched', async () => {
    const root = await tempRoot('orca-shipit-live-')
    const cacheDir = join(root, 'cache')
    const coordinationDir = join(root, 'coordination')
    await mkdir(cacheDir, { recursive: true })
    await mkdir(coordinationDir, { recursive: true })
    await writeFile(join(cacheDir, 'ShipItState.plist'), 'active')
    await writeFile(shipItInstallLockPath(coordinationDir), JSON.stringify({ pid: 3001 }))

    const result = await prepareShipItStaging({
      bundleId: 'com.stablyai.orca',
      cacheDir,
      coordinationDir,
      pid: 3002,
      isProcessAlive: (pid) => pid === 3001 || pid === 3002,
      listProcesses: async () => ''
    })

    expect(result).toEqual({ kind: 'skipped', reason: 'locked' })
    expect(existsSync(join(cacheDir, 'ShipItState.plist'))).toBe(true)
    expect(existsSync(shipItInstallLockPath(coordinationDir))).toBe(true)
  })
})
