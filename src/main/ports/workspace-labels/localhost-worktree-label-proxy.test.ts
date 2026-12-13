import http from 'node:http'
import net from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalhostWorktreeLabelProxy } from './localhost-worktree-label-proxy'

function sendRawHttp(port: number, payload: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.write(payload)
    })
    const chunks: Buffer[] = []
    socket.on('data', (chunk) => chunks.push(chunk))
    socket.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    socket.on('close', () => resolve(Buffer.concat(chunks).toString('utf8')))
    socket.on('error', reject)
    socket.setTimeout(1500, () => {
      socket.destroy()
      reject(new Error('Timed out waiting for proxy response'))
    })
  })
}

describe('LocalhostWorktreeLabelProxy', () => {
  const servers: http.Server[] = []
  const proxies: LocalhostWorktreeLabelProxy[] = []

  afterEach(async () => {
    for (const proxy of proxies.splice(0)) {
      await proxy.close()
    }
    for (const server of servers.splice(0)) {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  async function setupProxyAndUpstream(): Promise<{
    proxyPort: number
    labeledHost: string
    upstreamPort: number
    receivedHttp: { url: string; host: string | undefined; forwardedHost: string | undefined }[]
    receivedUpgrades: { url: string; host: string | undefined; forwardedHost: string | undefined }[]
  }> {
    const receivedHttp: {
      url: string
      host: string | undefined
      forwardedHost: string | undefined
    }[] = []
    const receivedUpgrades: {
      url: string
      host: string | undefined
      forwardedHost: string | undefined
    }[] = []
    const server = http.createServer((req, res) => {
      receivedHttp.push({
        url: req.url ?? '',
        host: req.headers.host,
        forwardedHost:
          typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host']
            : undefined
      })
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', connection: 'close' })
      res.end(req.url ?? '')
    })
    server.on('upgrade', (req, socket) => {
      receivedUpgrades.push({
        url: req.url ?? '',
        host: req.headers.host,
        forwardedHost:
          typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host']
            : undefined
      })
      socket.end(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nX-Echo-Path: ${req.url ?? ''}\r\n\r\n`
      )
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    servers.push(server)
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Failed to start echo server')
    }
    const proxy = new LocalhostWorktreeLabelProxy()
    proxies.push(proxy)
    const registered = await proxy.registerRoute({
      worktreeId: 'wt-1',
      projectName: 'orca',
      worktreeName: 'feature',
      targetUrl: `http://127.0.0.1:${address.port}`
    })
    const labeledUrl = new URL(registered.url)
    return {
      proxyPort: Number(labeledUrl.port),
      labeledHost: labeledUrl.host,
      upstreamPort: address.port,
      receivedHttp,
      receivedUpgrades
    }
  }

  it('preserves leading // path segments and header rewriting on HTTP requests', async () => {
    const { proxyPort, labeledHost, upstreamPort, receivedHttp } = await setupProxyAndUpstream()

    const response = await sendRawHttp(
      proxyPort,
      `GET //api/v1/users?x=1 HTTP/1.1\r\nHost: ${labeledHost}\r\nConnection: close\r\n\r\n`
    )
    expect(response).toContain('200 OK')
    expect(receivedHttp[0]).toEqual({
      url: '//api/v1/users?x=1',
      host: `127.0.0.1:${upstreamPort}`,
      forwardedHost: labeledHost
    })
  })

  it('forwards //bad:port/ws on Upgrade and HTTP without throwing ERR_INVALID_URL', async () => {
    const { proxyPort, labeledHost, upstreamPort, receivedHttp, receivedUpgrades } =
      await setupProxyAndUpstream()

    const upgradeResponse = await sendRawHttp(
      proxyPort,
      `GET //bad:port/ws HTTP/1.1\r\nHost: ${labeledHost}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`
    )
    expect(upgradeResponse).toContain('101 Switching Protocols')
    expect(upgradeResponse).toContain('X-Echo-Path: //bad:port/ws')
    expect(receivedUpgrades[0]).toEqual({
      url: '//bad:port/ws',
      host: `127.0.0.1:${upstreamPort}`,
      forwardedHost: labeledHost
    })

    const httpResponse = await sendRawHttp(
      proxyPort,
      `GET //bad:port/ws HTTP/1.1\r\nHost: ${labeledHost}\r\nConnection: close\r\n\r\n`
    )
    expect(httpResponse).toContain('200 OK')
    expect(receivedHttp[0]?.url).toBe('//bad:port/ws')
  })

  it('rejects malformed absolute-form targets with 400 on HTTP and socket close on Upgrade, and preserves 404/normal routing', async () => {
    const { proxyPort, labeledHost, upstreamPort, receivedHttp } = await setupProxyAndUpstream()

    const normal = await sendRawHttp(
      proxyPort,
      `GET /hello?a=1 HTTP/1.1\r\nHost: ${labeledHost}\r\nConnection: close\r\n\r\n`
    )
    expect(normal).toContain('200 OK')
    expect(receivedHttp[0]).toEqual({
      url: '/hello?a=1',
      host: `127.0.0.1:${upstreamPort}`,
      forwardedHost: labeledHost
    })

    const malformedHttp = await sendRawHttp(
      proxyPort,
      `GET http://bad:port/ws HTTP/1.1\r\nHost: ${labeledHost}\r\nConnection: close\r\n\r\n`
    )
    expect(malformedHttp).toContain('400 Bad Request')

    const malformedUpgrade = await sendRawHttp(
      proxyPort,
      `GET http://bad:port/ws HTTP/1.1\r\nHost: ${labeledHost}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`
    )
    expect(malformedUpgrade).toBe('')

    const unknownLabel = await sendRawHttp(
      proxyPort,
      `GET /hello HTTP/1.1\r\nHost: unknown.orca.localhost:${proxyPort}\r\nConnection: close\r\n\r\n`
    )
    expect(unknownLabel).toContain('404 Not Found')
  })
})
