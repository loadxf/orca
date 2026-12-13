import '../../pty-subprocess/testing/mock-descendant-sweep'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DaemonClient } from '../../transport/client/daemon-client'
import { getDaemonSocketPath } from '../../launch/daemon-spawner'
import { ProviderRelayHost } from '../../provider-relay/provider-relay-host'
import type { SubprocessHandle } from '../../sessions/session-subprocess-handle'
import { DaemonServer } from '../daemon-server'

function createMockSubprocess() {
  let notifyExit: ((code: number) => void) | null = null
  const kill = vi.fn(() => notifyExit?.(0))
  const forceKill = vi.fn(() => notifyExit?.(137))
  const handle: SubprocessHandle = {
    pid: 44449,
    getForegroundProcess: () => null,
    write() {},
    resize() {},
    kill,
    terminateOwnedTree: () => 'unavailable' as const,
    forceKill,
    signal() {},
    onData() {},
    onExit(callback) {
      notifyExit = callback
    },
    dispose() {}
  }
  return { handle, kill, forceKill }
}

const tempDirs: string[] = []
const activeServers: DaemonServer[] = []
const activeClients: DaemonClient[] = []

afterEach(async () => {
  vi.restoreAllMocks()
  for (const client of activeClients.splice(0)) {
    client.disconnect()
  }
  for (const server of activeServers.splice(0)) {
    await server.shutdown().catch(() => {})
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

async function startTestServer(spawnSubprocess: () => SubprocessHandle) {
  const dir = mkdtempSync(join(tmpdir(), 'daemon-shutdown-kill-'))
  tempDirs.push(dir)
  const socketPath = getDaemonSocketPath(dir)
  const tokenPath = join(dir, 'test.token')
  let resolveRpcShutdown!: () => void
  const rpcShutdownDone = new Promise<void>((resolve) => {
    resolveRpcShutdown = resolve
  })
  const server = new DaemonServer({
    socketPath,
    tokenPath,
    spawnSubprocess,
    hostTerminalLedgerDir: join(dir, 'terminals'),
    onRpcShutdown: () => resolveRpcShutdown()
  })
  activeServers.push(server)
  await server.start()
  const client = new DaemonClient({ socketPath, tokenPath })
  activeClients.push(client)
  await client.ensureConnected()
  return { server, client, rpcShutdownDone }
}

describe('daemon shutdown killSessions contract', () => {
  it('does not dispose host or provider relays when shutdown RPC passes killSessions: false', async () => {
    const proc = createMockSubprocess()
    const { server, client, rpcShutdownDone } = await startTestServer(() => proc.handle)
    const hostDisposeSpy = vi.spyOn(server.host, 'dispose')
    const relayDisposeSpy = vi.spyOn(ProviderRelayHost.prototype, 'dispose')

    await client.request('createOrAttach', {
      sessionId: 'keep-me',
      cols: 80,
      rows: 24
    })

    await client.request('shutdown', { killSessions: false })
    await rpcShutdownDone

    expect(hostDisposeSpy).not.toHaveBeenCalled()
    expect(relayDisposeSpy).not.toHaveBeenCalled()
    expect(proc.kill).not.toHaveBeenCalled()
    expect(proc.forceKill).not.toHaveBeenCalled()
  })

  it('disposes host and provider relays when shutdown RPC passes killSessions: true', async () => {
    const proc = createMockSubprocess()
    const { server, client, rpcShutdownDone } = await startTestServer(() => proc.handle)
    const hostDisposeSpy = vi.spyOn(server.host, 'dispose')
    const relayDisposeSpy = vi.spyOn(ProviderRelayHost.prototype, 'dispose')

    await client.request('createOrAttach', {
      sessionId: 'kill-me',
      cols: 80,
      rows: 24
    })

    await client.request('shutdown', { killSessions: true })
    await rpcShutdownDone

    expect(hostDisposeSpy).toHaveBeenCalled()
    expect(relayDisposeSpy).toHaveBeenCalled()
  })

  it('disposes host and provider relays on direct signal-driven server.shutdown()', async () => {
    const proc = createMockSubprocess()
    const { server } = await startTestServer(() => proc.handle)
    const hostDisposeSpy = vi.spyOn(server.host, 'dispose')
    const relayDisposeSpy = vi.spyOn(ProviderRelayHost.prototype, 'dispose')

    await server.shutdown()

    expect(hostDisposeSpy).toHaveBeenCalled()
    expect(relayDisposeSpy).toHaveBeenCalled()
  })
})
