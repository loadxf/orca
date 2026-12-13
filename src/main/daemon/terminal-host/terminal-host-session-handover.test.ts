import { EventEmitter } from 'node:events'
import { PassThrough, Writable } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClaimedAgentPtyOwnerRegistry } from '../../../shared/agent-session/lifecycle/leases/claimed-agent-pty-owner'
import type { Session } from '../sessions/session'

const spawnProcessMock = vi.hoisted(() => vi.fn())

vi.mock('@orca/process-host', () => ({
  spawnProcess: spawnProcessMock
}))

import { exportTerminalHostSessions } from './terminal-host-session-handover'

function makeSession(
  id: string,
  fd: number | null,
  overrides: {
    scrollbackAnsi?: string
    flushParsedWrites?: () => Promise<void>
  } = {}
) {
  const session = {
    sessionId: id,
    incarnationId: `inc-${id}`,
    pid: 4200 + (fd ?? 0),
    launchAgent: null,
    spawnMeta: { paneKey: `pane-${id}` },
    getMasterFd: vi.fn(() => fd),
    pauseProducer: vi.fn(),
    resumeProducer: vi.fn(),
    flushParsedWrites: vi.fn(overrides.flushParsedWrites ?? (async () => {})),
    getSnapshot: vi.fn(() => ({
      cols: 120,
      rows: 40,
      cwd: '/tmp/work',
      snapshotAnsi: 'snap',
      scrollbackAnsi: overrides.scrollbackAnsi ?? 'scroll',
      rehydrateSequences: 'rehydrate',
      outputSequence: 7
    })),
    getAppliedSize: vi.fn(() => ({ cols: 120, rows: 40 })),
    getCwd: vi.fn(() => '/tmp/work'),
    finishHandover: vi.fn()
  }
  return session
}

function makeSessionMap(...list: ReturnType<typeof makeSession>[]): Map<string, Session> {
  return new Map(
    list.map((session) => [
      session.sessionId,
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: exportTerminalHostSessions only accesses these stubbed Session fields and methods.
      session as unknown as Session
    ])
  )
}

class FakeHelperProcess extends EventEmitter {
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()
  stdin: Writable

  constructor(stdin: Writable) {
    super()
    this.stdin = stdin
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  spawnProcessMock.mockReset()
})

describe('exportTerminalHostSessions', () => {
  it('handles EPIPE on helper.stdin without crashing, preserves stderr, and resumes producers', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
    const s1 = makeSession('s1', 11, { scrollbackAnsi: 'x'.repeat(256 * 1024) })
    const sessions = makeSessionMap(s1)

    spawnProcessMock.mockImplementation(() => {
      const helper = new FakeHelperProcess(
        new Writable({
          write(_chunk, _encoding, callback) {
            const epipe = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })
            callback(epipe)
            queueMicrotask(() => {
              helper.emit('exit', 1, null)
              helper.stderr.end('handover rejected: bad token\n')
              helper.stdout.end()
              helper.emit('close', 1, null)
            })
          }
        })
      )
      return helper
    })

    await expect(
      exportTerminalHostSessions(sessions, '/tmp/staged.sock', 'tok', '/bin/orca-terminal-host')
    ).rejects.toThrow('handover helper exited with code 1: handover rejected: bad token')

    expect(s1.pauseProducer).toHaveBeenCalledTimes(1)
    expect(s1.resumeProducer).toHaveBeenCalledTimes(1)
    expect(s1.finishHandover).not.toHaveBeenCalled()
    expect(sessions.has('s1')).toBe(true)
  })

  it('resumes already-paused session producers if preparation fails mid-loop', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
    const s1 = makeSession('s1', 11)
    const s2 = makeSession('s2', 12, {
      flushParsedWrites: async () => {
        throw new Error('flush failed')
      }
    })
    const sessions = makeSessionMap(s1, s2)

    await expect(
      exportTerminalHostSessions(sessions, '/tmp/staged.sock', 'tok', '/bin/orca-terminal-host')
    ).rejects.toThrow('flush failed')

    expect(s1.pauseProducer).toHaveBeenCalledTimes(1)
    expect(s1.resumeProducer).toHaveBeenCalledTimes(1)
    expect(s2.pauseProducer).toHaveBeenCalledTimes(1)
    expect(s2.resumeProducer).toHaveBeenCalledTimes(1)
    expect(spawnProcessMock).not.toHaveBeenCalled()
  })

  it('preserves win32 rejection and exact manifest/stdio/cleanup contract on clean exit', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
    await expect(
      exportTerminalHostSessions(new Map(), '/tmp/staged.sock', 'tok', '/bin/orca-terminal-host')
    ).rejects.toThrow('Live PTY FD handover is only supported on Unix')

    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
    const s1 = makeSession('s1', 14)
    const s2 = makeSession('s2', 19)
    const sessions = makeSessionMap(s1, s2)
    const release = vi.fn()
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: exportTerminalHostSessions only calls listForPty and release on agentSessionOwners.
    const owners = {
      listForPty: vi.fn((id: string) => [{ ownerId: `owner-${id}` }]),
      release
    } as unknown as ClaimedAgentPtyOwnerRegistry

    let capturedManifest = ''
    spawnProcessMock.mockImplementation(() => {
      const helper = new FakeHelperProcess(
        new Writable({
          write(chunk, _encoding, callback) {
            capturedManifest += chunk.toString('utf8')
            callback()
          },
          final(callback) {
            callback()
            queueMicrotask(() => {
              helper.stdout.end()
              helper.stderr.end()
              helper.emit('exit', 0, null)
              helper.emit('close', 0, null)
            })
          }
        })
      )
      return helper
    })

    const res = await exportTerminalHostSessions(
      sessions,
      '/tmp/staged.sock',
      'tok',
      '/bin/orca-terminal-host',
      owners
    )

    expect(res).toEqual({ exported: 2, sessionIds: ['s1', 's2'] })
    expect(spawnProcessMock).toHaveBeenCalledWith({
      program: '/bin/orca-terminal-host',
      args: ['--send-handover', '--target-socket', '/tmp/staged.sock', '--target-token', 'tok'],
      stdio: ['pipe', 'pipe', 'pipe', 14, 19]
    })
    const parsed: unknown = JSON.parse(capturedManifest)
    expect(Array.isArray(parsed)).toBe(true)
    if (!Array.isArray(parsed)) {
      throw new Error('Expected handover manifest to be a JSON array')
    }
    expect(
      parsed.map((item: unknown) =>
        typeof item === 'object' && item !== null && 'fd' in item && 'sessionId' in item
          ? { fd: item.fd, sessionId: item.sessionId }
          : null
      )
    ).toEqual([
      { fd: 3, sessionId: 's1' },
      { fd: 4, sessionId: 's2' }
    ])
    expect(parsed[0]).toMatchObject({
      fd: 3,
      sessionId: 's1',
      incarnationId: 'inc-s1',
      cols: 120,
      rows: 40,
      cwd: '/tmp/work',
      snapshotAnsi: 'snap',
      scrollbackAnsi: 'scroll',
      rehydrateSequences: 'rehydrate',
      outputSequence: 7,
      agentOwners: [{ ownerId: 'owner-s1' }]
    })
    expect(sessions.size).toBe(0)
    expect(release).toHaveBeenCalledWith('s1')
    expect(release).toHaveBeenCalledWith('s2')
    expect(s1.finishHandover).toHaveBeenCalledTimes(1)
    expect(s2.finishHandover).toHaveBeenCalledTimes(1)
    expect(s1.resumeProducer).not.toHaveBeenCalled()
  })
})
