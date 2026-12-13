import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const readPidRecordMock = vi.hoisted(() => vi.fn())
const tryLaunchRustDaemonMock = vi.hoisted(() => vi.fn())
const terminateChildMock = vi.hoisted(() => vi.fn())
const trackLaunchMock = vi.hoisted(() => vi.fn())
const clientRequestMock = vi.hoisted(() => vi.fn())
const clientEnsureConnectedMock = vi.hoisted(() => vi.fn())
const clientDisconnectMock = vi.hoisted(() => vi.fn())

vi.mock('../endpoint/identity/daemon-endpoint-incarnation', () => ({
  readDaemonPidRecordAsync: readPidRecordMock
}))

vi.mock('./rust-daemon-launch', () => ({
  tryLaunchRustDaemon: tryLaunchRustDaemonMock
}))

vi.mock('./daemon-launched-child', () => ({
  terminateLaunchedDaemonChild: terminateChildMock
}))

vi.mock('../../telemetry/rust-native-daemon-telemetry', () => ({
  trackRustNativeDaemonLaunch: trackLaunchMock
}))

vi.mock('../transport/client/daemon-client', () => ({
  DaemonClient: class MockDaemonClient {
    socketPath: string
    tokenPath: string
    constructor(opts: { socketPath: string; tokenPath: string }) {
      this.socketPath = opts.socketPath
      this.tokenPath = opts.tokenPath
    }
    ensureConnectedWithin = clientEnsureConnectedMock
    request = clientRequestMock
    disconnect = clientDisconnectMock
  }
}))

import { tryLiveHandoverToRustDaemon } from './rust-daemon-handover'

const tempDirs: string[] = []

afterEach(() => {
  vi.restoreAllMocks()
  readPidRecordMock.mockReset()
  tryLaunchRustDaemonMock.mockReset()
  terminateChildMock.mockReset()
  trackLaunchMock.mockReset()
  clientRequestMock.mockReset()
  clientEnsureConnectedMock.mockReset()
  clientDisconnectMock.mockReset()
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function makeParams() {
  const dir = mkdtempSync(join(tmpdir(), 'rust-handover-'))
  tempDirs.push(dir)
  return {
    dir,
    params: {
      entryPath: '/bin/orca-terminal-host',
      userDataPath: dir,
      socketPath: join(dir, 'daemon.sock'),
      tokenPath: join(dir, 'daemon.tok'),
      pidPath: join(dir, 'daemon.pid'),
      launchNonce: 'nonce-1',
      macosLoginSessionWatch: false
    }
  }
}

describe('tryLiveHandoverToRustDaemon', () => {
  it('aborts handover before exportSessions and preserves incumbent when live provider relays exist', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
    const { params } = makeParams()
    readPidRecordMock.mockResolvedValue({ entryPath: '/app/daemon-entry.js' })
    const stagedChild = { pid: 5555 }
    const stagedClient = {
      request: vi.fn(),
      disconnect: vi.fn()
    }
    tryLaunchRustDaemonMock.mockImplementation(async (stagedParams: { tokenPath: string }) => {
      writeFileSync(stagedParams.tokenPath, 'staging-token', 'utf8')
      return { child: stagedChild, client: stagedClient, ownsTransferredSessions: false }
    })
    clientEnsureConnectedMock.mockResolvedValue(undefined)
    clientRequestMock.mockImplementation(async (type: string) => {
      if (type === 'listSessions') {
        return {
          sessions: [{ sessionId: 's1', isAlive: true }],
          liveRelays: 1,
          runningRelays: 1
        }
      }
      if (type === 'exportSessions') {
        return { exported: 1, sessionIds: ['s1'] }
      }
      if (type === 'shutdownIfIdle') {
        return { retiring: false }
      }
      if (type === 'shutdown') {
        return {}
      }
      return {}
    })

    const beforeHandover = vi.fn()
    const result = await tryLiveHandoverToRustDaemon(
      params,
      '/bin/orca-terminal-host',
      beforeHandover
    )

    expect(result).toBeNull()
    const calledTypes = clientRequestMock.mock.calls.map(([type]) => type)
    expect(calledTypes).not.toContain('exportSessions')
    expect(calledTypes).not.toContain('shutdown')
    expect(calledTypes).not.toContain('shutdownIfIdle')
    expect(tryLaunchRustDaemonMock).not.toHaveBeenCalled()
    expect(beforeHandover).not.toHaveBeenCalled()
  })

  it('aborts and cleans up staged child if a relay starts while staged Rust daemon is booting', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
    const { params } = makeParams()
    readPidRecordMock.mockResolvedValue({ entryPath: '/app/daemon-entry.js' })
    const stagedChild = { pid: 5556 }
    const stagedClient = {
      request: vi.fn(),
      disconnect: vi.fn()
    }
    tryLaunchRustDaemonMock.mockImplementation(async (stagedParams: { tokenPath: string }) => {
      writeFileSync(stagedParams.tokenPath, 'staging-token', 'utf8')
      return { child: stagedChild, client: stagedClient, ownsTransferredSessions: false }
    })
    clientEnsureConnectedMock.mockResolvedValue(undefined)
    let listCalls = 0
    clientRequestMock.mockImplementation(async (type: string) => {
      if (type === 'listSessions') {
        listCalls += 1
        return listCalls === 1
          ? { sessions: [{ sessionId: 's1', isAlive: true }], liveRelays: 0, runningRelays: 0 }
          : { sessions: [{ sessionId: 's1', isAlive: true }], liveRelays: 1, runningRelays: 1 }
      }
      return {}
    })

    const result = await tryLiveHandoverToRustDaemon(params, '/bin/orca-terminal-host')

    expect(result).toBeNull()
    const calledTypes = clientRequestMock.mock.calls.map(([type]) => type)
    expect(calledTypes).not.toContain('exportSessions')
    expect(calledTypes).not.toContain('shutdown')
    expect(terminateChildMock).toHaveBeenCalledWith(stagedChild)
  })

  it('never kills staged child once sessions were exported even if later rebind fails', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
    const { params } = makeParams()
    readPidRecordMock.mockResolvedValue({ entryPath: '/app/daemon-entry.js' })
    const stagedChild = { pid: 5557 }
    const stagedClient = {
      request: vi.fn().mockRejectedValue(new Error('rebind failed')),
      disconnect: vi.fn()
    }
    tryLaunchRustDaemonMock.mockImplementation(async (stagedParams: { tokenPath: string }) => {
      writeFileSync(stagedParams.tokenPath, 'staging-token', 'utf8')
      return { child: stagedChild, client: stagedClient, ownsTransferredSessions: false }
    })
    clientEnsureConnectedMock.mockResolvedValue(undefined)
    clientRequestMock.mockImplementation(async (type: string) => {
      if (type === 'listSessions') {
        return { sessions: [{ sessionId: 's1', isAlive: true }], liveRelays: 0, runningRelays: 0 }
      }
      if (type === 'exportSessions') {
        return { exported: 1, sessionIds: ['s1'] }
      }
      if (type === 'shutdownIfIdle') {
        return { retiring: false }
      }
      if (type === 'shutdown') {
        throw new Error('shutdown failed')
      }
      return {}
    })

    const result = await tryLiveHandoverToRustDaemon(params, '/bin/orca-terminal-host')

    expect(result).toBeNull()
    expect(terminateChildMock).not.toHaveBeenCalled()
  })
})
