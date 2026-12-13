import { spawn as spawnChild } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PipedProcessSpawner } from '@orca/process-host/process-spec'
import type { WslDistroGateNote } from '../discovery/wsl-background-distro-gate'
import { WslDistroNotRunningError } from './wsl-orcad-connection-errors'
import { fenceTransportOnStop, openWslConnectStopFence } from './wsl-orcad-connect-stop-fence'
import { createWslOrcadHostTransport } from './wsl-orcad-host-transport'
import { withOwnBuildLaunchEnv } from './wsl-orcad-own-build-launch-env'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function makeStopFence(distro: string) {
  let listener: ((note: WslDistroGateNote) => void) | null = null
  const fence = openWslConnectStopFence(distro, (cb) => {
    listener = cb
    return () => {
      listener = null
    }
  })
  return {
    fence,
    trip: () => listener?.({ kind: 'stopped', distro })
  }
}

const TARGET = {
  kind: 'wsl' as const,
  id: 'wsl:Ubuntu-24.04',
  distro: 'Ubuntu-24.04',
  label: 'Ubuntu-24.04'
}

describe('fenceTransportOnStop', () => {
  it('enforces the stop fence on transports derived via withCommandFence', async () => {
    const spawn = vi.fn<PipedProcessSpawner>(() =>
      spawnChild(process.execPath, ['-e', ''], { stdio: 'pipe' })
    )
    const { fence, trip } = makeStopFence(TARGET.distro)
    const base = createWslOrcadHostTransport({
      target: TARGET,
      spawn,
      commandLoops: false
    })
    const wrapped = withOwnBuildLaunchEnv(fenceTransportOnStop(base, fence), () => '1.0.0')
    const cmdFenced = wrapped.withCommandFence!('lock_fence;')

    // While running, command fence prepends to guest shell commands and prototype metadata survives.
    const liveChannel = await cmdFenced.exec('echo hi')
    liveChannel.destroy()
    expect(spawn).toHaveBeenCalledTimes(1)
    expect(spawn.mock.calls[0][0].args?.at(-1)).toBe('lock_fence; echo hi')
    expect(cmdFenced.getTarget()).toEqual(TARGET)
    expect(cmdFenced.orcadLaunchDetach).toBe('setsid')
    expect(cmdFenced.getConnectGeneration()).toBe(0)
    expect(cmdFenced.usesSystemSshTransport()).toBe(false)

    // Once stopped, derived command-fenced transports must reject before spawning wsl.exe.
    trip()
    await expect(cmdFenced.exec('echo after-stop')).rejects.toBeInstanceOf(WslDistroNotRunningError)
    await expect(cmdFenced.execWithClosedStdin!('echo after-stop')).rejects.toBeInstanceOf(
      WslDistroNotRunningError
    )
    expect(spawn).toHaveBeenCalledTimes(1)
    fence.dispose()
  })

  it('stops mid-upload nested exec calls when the distro stops after staging', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'orca-wsl-stop-fence-'))
    tempDirs.push(dir)
    await writeFile(join(dir, 'hello.txt'), 'hello\n')

    const { fence, trip } = makeStopFence(TARGET.distro)
    // Simulate a successful stageFromTarCommand that outputs the execCommand end-fence marker,
    // then immediately trips the stop fence before verifyAndPromoteCommand can spawn.
    const spawn = vi.fn<PipedProcessSpawner>((spec) => {
      const script = spec.args?.at(-1) ?? ''
      const markerMatch = script.match(/__ORCA_END_[0-9a-f]+__/)
      const marker = markerMatch?.[0] ?? ''
      trip()
      return spawnChild(
        process.execPath,
        [
          '-e',
          `process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write(${JSON.stringify(`\n${marker} 0\n`)}); });`
        ],
        { stdio: 'pipe' }
      )
    })
    const base = createWslOrcadHostTransport({
      target: TARGET,
      spawn,
      commandLoops: false
    })
    const fenced = fenceTransportOnStop(base, fence)

    await expect(fenced.uploadDirectory(dir, '/tmp/dest')).rejects.toBeInstanceOf(
      WslDistroNotRunningError
    )
    expect(spawn).toHaveBeenCalledTimes(1)
    fence.dispose()
  })

  it('blocks execWithClosedStdin fallback spawn if the distro stops while a command loop fails', async () => {
    const { fence, trip } = makeStopFence(TARGET.distro)
    const spawn = vi.fn<PipedProcessSpawner>(() => {
      // Loop fails/exits immediately while simultaneously emitting the distro-stopped note.
      trip()
      return spawnChild(process.execPath, ['-e', 'process.exit(1)'], { stdio: 'pipe' })
    })
    const base = createWslOrcadHostTransport({
      target: TARGET,
      spawn,
      commandLoops: true
    })
    const fenced = fenceTransportOnStop(base, fence)

    await expect(fenced.execWithClosedStdin!('echo probe')).rejects.toBeInstanceOf(
      WslDistroNotRunningError
    )
    // Only the initial loop attempt spawned; the post-await fallback to exec() was blocked by the fence.
    expect(spawn).toHaveBeenCalledTimes(1)
    base.dispose()
    fence.dispose()
  })
})
