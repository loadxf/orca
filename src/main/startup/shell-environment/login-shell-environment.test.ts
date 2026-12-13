import { ChildProcess } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import type * as processHost from '@orca/process-host'
import { spawnProcess } from '@orca/process-host'
import type * as hydrateShellPath from './hydrate-shell-path'
import {
  _resetHydrateShellPathCache,
  configureWindowsShellPathHydration,
  withLaunchPath
} from './hydrate-shell-path'
import { captureLoginShellEnvironment } from './login-shell-environment'

vi.mock('@orca/process-host', async (actual) => {
  const module = await actual<typeof processHost>()
  return { ...module, spawnProcess: vi.fn(module.spawnProcess) }
})

vi.mock('./hydrate-shell-path', async (actual) => {
  const module = await actual<typeof hydrateShellPath>()
  return { ...module, withLaunchPath: vi.fn(module.withLaunchPath) }
})

const launchPath = process.env.PATH
const launchShell = process.env.SHELL
let dir: string | null = null
let actualSpawnProcess: typeof processHost.spawnProcess

beforeAll(async () => {
  actualSpawnProcess = (await vi.importActual<typeof processHost>('@orca/process-host'))
    .spawnProcess
})

afterEach(() => {
  process.env.PATH = launchPath
  if (launchShell === undefined) {
    delete process.env.SHELL
  } else {
    process.env.SHELL = launchShell
  }
  _resetHydrateShellPathCache()
  vi.mocked(spawnProcess).mockReset()
  vi.mocked(spawnProcess).mockImplementation(actualSpawnProcess)
  if (dir) {
    rmSync(dir, { recursive: true, force: true })
    dir = null
  }
})

it.skipIf(process.platform === 'win32')(
  'runs the profile on the launch PATH, so profile entries appear once',
  async () => {
    dir = mkdtempSync(join(tmpdir(), 'orca-login-shell-'))
    const rcBin = join(dir, 'rc-bin')
    const orcaSeeded = join(dir, 'orca-seeded-bin')
    const shell = join(dir, 'fake-shell')
    // Stands in for `zsh -ilc`: the "rc file" prepends rcBin, then the command runs.
    writeFileSync(shell, `#!/bin/sh\nexport PATH="${rcBin}:$PATH"\nexec /bin/sh -c "$2"\n`)
    chmodSync(shell, 0o755)
    // Startup hydration already merged the profile's entries and Orca's seeded dirs into process.env.
    process.env.PATH = [rcBin, launchPath, orcaSeeded].join(delimiter)

    const capture = await captureLoginShellEnvironment({ shellOverride: shell })

    expect(capture.status).toBe('captured')
    const segments = capture.env.PATH!.split(delimiter)
    expect(segments.filter((segment) => segment === rcBin)).toHaveLength(1)
    expect(segments[0]).toBe(rcBin)
    expect(segments).toContain(orcaSeeded)
  }
)

it.skipIf(process.platform === 'win32')('a cached read builds no probe env', async () => {
  vi.mocked(withLaunchPath).mockClear()
  const spawner = vi.fn(async () => ({ PATH: '/captured' }))
  const shellOverride = '/bin/cached-read-shell'
  expect((await captureLoginShellEnvironment({ shellOverride, spawner })).status).toBe('captured')
  expect(vi.mocked(withLaunchPath)).toHaveBeenCalledTimes(1)

  await captureLoginShellEnvironment({ shellOverride, spawner })
  await captureLoginShellEnvironment({ shellOverride, spawner, cachedOnly: true })
  expect(spawner).toHaveBeenCalledTimes(1)
  expect(vi.mocked(withLaunchPath)).toHaveBeenCalledTimes(1)
})

function createFakeShellProcess(stdoutPayload: Buffer): ReturnType<typeof spawnProcess> {
  const stdout = new PassThrough()
  const child = new ChildProcess()
  Object.defineProperties(child, {
    stdin: { value: new PassThrough(), configurable: true },
    stdout: { value: stdout, configurable: true },
    stderr: { value: new PassThrough(), configurable: true },
    kill: { value: vi.fn(() => true), configurable: true },
    pid: { value: 424242, configurable: true }
  })
  stdout.once('end', () => {
    child.emit('close', 0, null)
  })
  queueMicrotask(() => {
    stdout.end(stdoutPayload)
  })
  return child
}

it('falls back to the secondary shell when primary spawnProcess throws synchronously (e.g. Store pwsh EPERM)', async () => {
  const primaryShell =
    process.platform === 'win32'
      ? 'C:\\Program Files\\WindowsApps\\pwsh.exe'
      : '/bin/primary-eperm-shell'
  const fallbackShell =
    process.platform === 'win32'
      ? 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
      : '/bin/fallback-shell'
  if (process.platform === 'win32') {
    configureWindowsShellPathHydration(primaryShell, null, fallbackShell)
  } else {
    process.env.SHELL = primaryShell
    configureWindowsShellPathHydration(null, null, fallbackShell)
  }

  const expectedPayload =
    process.platform === 'win32'
      ? Buffer.from(
          `__ORCA_LOGIN_SHELL_ENV_START__${JSON.stringify({ FROM_FALLBACK: 'yes', PATH: 'C:\\Tools' })}__ORCA_LOGIN_SHELL_ENV_END__`,
          'utf8'
        )
      : Buffer.from(
          '\0__ORCA_LOGIN_SHELL_ENV_START__\0FROM_FALLBACK=yes\0PATH=/fallback/bin\0__ORCA_LOGIN_SHELL_ENV_END__\0',
          'utf8'
        )

  const spawnedPrograms: string[] = []
  vi.mocked(spawnProcess).mockImplementation((options) => {
    spawnedPrograms.push(options.program)
    if (options.program === primaryShell) {
      throw Object.assign(new Error('spawn EPERM'), { code: 'EPERM' })
    }
    return createFakeShellProcess(expectedPayload)
  })

  const exitListenersBefore = process.listenerCount('exit')
  const capture = await captureLoginShellEnvironment({
    env: { BASE_VAR: '1' }
  })

  expect(spawnedPrograms).toEqual([primaryShell, fallbackShell])
  expect(capture.status).toBe('captured')
  expect(capture.env.FROM_FALLBACK).toBe('yes')
  expect(process.listenerCount('exit')).toBe(exitListenersBefore)
})
