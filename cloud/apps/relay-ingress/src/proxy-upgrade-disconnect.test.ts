import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:https'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { connect as tlsConnect } from 'node:tls'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createIngressProxy } from './proxy.js'

const SECRET = 's'.repeat(40)
const ORIGIN = 'https://cn.relay.example'
const dir = mkdtempSync(join(tmpdir(), 'relay-ingress-disconnect-test-'))
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'ec',
    '-pkeyopt',
    'ec_paramgen_curve:prime256v1',
    '-nodes',
    '-days',
    '1',
    '-subj',
    '/CN=localhost',
    '-addext',
    'subjectAltName=DNS:localhost,IP:127.0.0.1',
    '-keyout',
    join(dir, 'key.pem'),
    '-out',
    join(dir, 'cert.pem')
  ],
  { stdio: 'ignore' }
)
const tls = { key: readFileSync(join(dir, 'key.pem')), cert: readFileSync(join(dir, 'cert.pem')) }

function listen(server: {
  listen: (port: number, host: string, cb: () => void) => unknown
  address: () => unknown
}): Promise<number> {
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port))
  )
}

function rawUpgradeRequest(path: string, port: number): string {
  return (
    `GET ${path} HTTP/1.1\r\n` +
    `Host: localhost:${port}\r\n` +
    `Upgrade: websocket\r\n` +
    `Connection: Upgrade\r\n` +
    `Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n` +
    `Sec-WebSocket-Version: 13\r\n\r\n`
  )
}

describe('ingress proxy upgrade disconnect during async signing', () => {
  const cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    vi.restoreAllMocks()
    while (cleanups.length > 0) {
      await cleanups.pop()!()
    }
  })

  async function startProxy(drainMs = 1_200) {
    let upstreamUpgrades = 0
    const events: Record<string, unknown>[] = []
    const upstream: Server = createServer(tls, (_req, res) => {
      res.writeHead(200).end('ok')
    })
    upstream.on('upgrade', (_req, socket) => {
      upstreamUpgrades++
      socket.end('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n')
    })
    const upstreamPort = await listen(upstream)
    const proxy = createIngressProxy({
      name: 'cn',
      publicOrigin: ORIGIN,
      upstream: new URL(`https://127.0.0.1:${upstreamPort}`),
      upstreamCa: tls.cert,
      secret: SECRET,
      tls,
      idleTimeoutMs: 30_000,
      drainDelayMs: 20,
      drainMs,
      log: (event) => events.push(event)
    })
    const proxyPort = await listen(proxy.server)
    const healthPort = await listen(proxy.health)

    cleanups.push(async () => {
      await proxy.drain()
      upstream.closeAllConnections?.()
      await new Promise<void>((resolve) => upstream.close(() => resolve()))
    })

    return {
      proxy,
      proxyPort,
      healthPort,
      events,
      getUpstreamUpgrades: () => upstreamUpgrades
    }
  }

  it('does not leak tunnels, dial upstream, or stall drain when client disconnects during outboundHeaders signing', async () => {
    const { proxy, proxyPort, healthPort, events, getUpstreamUpgrades } = await startProxy(1_200)

    const realSign = crypto.subtle.sign.bind(crypto.subtle)
    vi.spyOn(crypto.subtle, 'sign').mockImplementation(async (algorithm, key, data) => {
      await new Promise((resolve) => setTimeout(resolve, 40))
      return await realSign(algorithm, key, data)
    })

    const client = tlsConnect({ host: '127.0.0.1', port: proxyPort, ca: tls.cert, servername: 'localhost' })
    await new Promise<void>((resolve, reject) => {
      client.once('secureConnect', resolve)
      client.once('error', reject)
    })
    client.on('error', () => {})

    const upgradeSeen = new Promise<void>((resolve) => {
      proxy.server.once('upgrade', () => {
        // Client drops the connection while signIngressHeader is still pending.
        client.destroy()
        resolve()
      })
    })
    client.write(rawUpgradeRequest('/v1/connect/AbCdEfGhIjKlMnOp', proxyPort))
    await upgradeSeen

    // Wait for delayed signIngressHeader to resolve and onUpgrade to finish.
    await new Promise((resolve) => setTimeout(resolve, 100))

    const stats = (await (await fetch(`http://127.0.0.1:${healthPort}/stats`)).json()) as {
      tunnels: number
      opened: number
    }
    expect(stats.tunnels).toBe(0)
    expect(stats.opened).toBe(0)
    expect(getUpstreamUpgrades()).toBe(0)

    const drainStarted = Date.now()
    await proxy.drain()
    const drainElapsedMs = Date.now() - drainStarted
    expect(drainElapsedMs).toBeLessThan(600)
    expect(events.at(-1)).toMatchObject({ event: 'drain_done', cut: 0 })
  })

  it('returns 503 and avoids dialing upstream if drain starts while outboundHeaders signing is in flight', async () => {
    const { proxy, proxyPort, getUpstreamUpgrades } = await startProxy(800)

    const realSign = crypto.subtle.sign.bind(crypto.subtle)
    vi.spyOn(crypto.subtle, 'sign').mockImplementation(async (algorithm, key, data) => {
      await new Promise((resolve) => setTimeout(resolve, 40))
      return await realSign(algorithm, key, data)
    })

    const client = tlsConnect({ host: '127.0.0.1', port: proxyPort, ca: tls.cert, servername: 'localhost' })
    await new Promise<void>((resolve, reject) => {
      client.once('secureConnect', resolve)
      client.once('error', reject)
    })
    client.on('error', () => {})

    let drainPromise: Promise<void> | undefined
    proxy.server.once('upgrade', () => {
      drainPromise = proxy.drain()
    })

    const responsePromise = new Promise<string>((resolve) => {
      let data = ''
      client.setEncoding('utf8')
      client.on('data', (chunk) => {
        data += chunk
        if (data.includes('\r\n\r\n')) resolve(data.split('\r\n')[0] ?? '')
      })
      client.once('end', () => resolve(data.split('\r\n')[0] ?? ''))
    })

    client.write(rawUpgradeRequest('/v1/connect/AbCdEfGhIjKlMnOp', proxyPort))
    expect(await responsePromise).toBe('HTTP/1.1 503 Service Unavailable')
    client.destroy()
    await drainPromise
    expect(proxy.stats.tunnels).toBe(0)
    expect(getUpstreamUpgrades()).toBe(0)
  })
})

process.once('exit', () => {
  rmSync(dir, { recursive: true, force: true })
})
