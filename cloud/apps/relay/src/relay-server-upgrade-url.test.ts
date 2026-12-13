import { afterEach, describe, expect, it } from 'vitest'
import { createConnection } from 'node:net'
import type { AddressInfo } from 'node:net'
import { loadRelayConfig } from './config.js'
import { openInMemoryRelayDatabase } from './database/database.js'
import { createRelayServer } from './relay-server.js'

function sendRawUpgrade(port: number, target: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port }, () => {
      socket.write(
        `GET ${target} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\n` +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n` +
          `Sec-WebSocket-Version: 13\r\n\r\n`
      )
    })
    let buffer = ''
    const timer = setTimeout(() => {
      socket.destroy()
      reject(new Error(`timed out waiting for upgrade response for ${target}`))
    }, 3_000)
    socket.setEncoding('utf8')
    socket.on('data', (chunk) => {
      buffer += chunk
      if (buffer.includes('\r\n\r\n')) {
        clearTimeout(timer)
        socket.destroy()
        resolve(buffer.split('\r\n')[0] ?? '')
      }
    })
    socket.on('end', () => {
      clearTimeout(timer)
      resolve(buffer.split('\r\n')[0] ?? '')
    })
    socket.on('error', (error) => {
      clearTimeout(timer)
      if (buffer.length > 0) {
        resolve(buffer.split('\r\n')[0] ?? '')
        return
      }
      reject(error)
    })
  })
}

function testConfig() {
  return loadRelayConfig({
    ORCA_RELAY_PUBLIC_URL: 'http://127.0.0.1:8080',
    ORCA_RELAY_CELL_URL: 'http://127.0.0.1:8080',
    ORCA_RELAY_AUTH_ISSUER: 'https://auth.example.test',
    ORCA_RELAY_JWKS_URL: 'https://auth.example.test/.well-known/jwks.json',
    ORCA_RELAY_ASSIGNMENT_SIGNING_KEY: '0123456789abcdef0123456789abcdef',
    ORCA_RELAY_ROLE: 'combined',
    ORCA_RELAY_CELL_ID: 'test-cell',
    ORCA_RELAY_CELL_CONNECTION_HARD_CAP: '600',
    ORCA_RELAY_CELL_CONNECTION_UNOBSERVED_BOUND: '10',
    ORCA_RELAY_ADMIN_AUDIENCE: 'https://admin.example.test',
    ORCA_RELAY_DEPLOY_SERVICE_ACCOUNT: 'deploy@example.test'
  })
}

describe('relay server upgrade URL validation', () => {
  const cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!()
    }
  })

  it('rejects malformed and scheme-relative upgrade targets with 400 without crashing or leaking admission units', async () => {
    const database = await openInMemoryRelayDatabase()
    const relay = createRelayServer(testConfig(), database, {
      connectionLedgerLimits: { hardCap: 20, controlReserve: 4 }
    })
    await new Promise<void>((resolve) => relay.server.listen(0, '127.0.0.1', resolve))
    cleanups.push(async () => {
      if ('closeAllConnections' in relay.server) relay.server.closeAllConnections()
      await new Promise<void>((resolve) => relay.server.close(() => resolve()))
      await database.close()
    })
    const { port } = relay.server.address() as AddressInfo

    // Scheme-relative targets with invalid authority previously threw uncaught TypeError [ERR_INVALID_URL].
    expect(await sendRawUpgrade(port, '//a:b')).toBe('HTTP/1.1 400 Bad Request')
    expect(await sendRawUpgrade(port, '//[::1')).toBe('HTTP/1.1 400 Bad Request')
    // Scheme-relative target with valid authority must not be misparsed as /v1/connect/<hostId>.
    expect(await sendRawUpgrade(port, '//evil.com/v1/connect/abcdefghijklmnop')).toBe(
      'HTTP/1.1 400 Bad Request'
    )
    // Preserve existing query-string, percent-escape, unknown-path, and valid upgrade behavior.
    expect(await sendRawUpgrade(port, '/v1/connect/abcdefghijklmnop?foo=bar')).toBe(
      'HTTP/1.1 400 Bad Request'
    )
    expect(await sendRawUpgrade(port, '/v1/connect/%E0%A4%A')).toBe(
      'HTTP/1.1 429 Too Many Requests'
    )
    expect(await sendRawUpgrade(port, '/unknown')).toBe('HTTP/1.1 404 Not Found')
    expect(await sendRawUpgrade(port, '/v1/connect/abcdefghijklmnop')).toBe(
      'HTTP/1.1 101 Switching Protocols'
    )

    // Allow close cleanup on the 101 test socket to settle.
    await new Promise((resolve) => setTimeout(resolve, 50))
    const counts = relay.runtimeCounts()
    expect(counts.preAuthConnections).toBe(0)
    expect(counts.totalConnections).toBe(0)
    expect(counts.inFlightConnections).toBe(0)
    expect(counts.reservedConnectionUnits).toBe(0)
    expect(counts.enforcedConnectionUnits).toBe(0)
  })
})
