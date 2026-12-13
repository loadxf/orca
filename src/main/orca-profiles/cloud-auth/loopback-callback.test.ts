import { subscribe, unsubscribe } from 'node:diagnostics_channel'
import { once } from 'node:events'
import { request as httpRequest, IncomingMessage, ServerResponse } from 'node:http'
import { connect as netConnect } from 'node:net'
import { describe, expect, it } from 'vitest'
import { serveHeldLoopbackCallback, serveLoopbackCallback } from './loopback-callback'

const ERRORS = {
  timeout: 'timeout',
  cancelled: 'cancelled',
  unavailable: 'unavailable',
  failed: 'failed'
}

function connectionRefused(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = netConnect({ host: '127.0.0.1', port })
    socket.once('connect', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      socket.destroy()
      resolve(error.code === 'ECONNREFUSED')
    })
  })
}

async function waitForPortClosed(port: number): Promise<void> {
  await expect
    .poll(() => connectionRefused(port), {
      timeout: 500,
      interval: 15,
      message: `Expected loopback server on port ${port} to be closed, but it is still listening`
    })
    .toBe(true)
}

/** The server's response to the next request for `path`; it settles after the handler has run. */
function serverResponseFor(path: string): Promise<ServerResponse> {
  const seen = Promise.withResolvers<ServerResponse>()
  const onRequestStart = (message: unknown): void => {
    if (typeof message !== 'object' || message === null) {
      return
    }
    const request = 'request' in message ? message.request : undefined
    const response = 'response' in message ? message.response : undefined
    if (
      request instanceof IncomingMessage &&
      response instanceof ServerResponse &&
      request.url === path
    ) {
      unsubscribe('http.server.request.start', onRequestStart)
      seen.resolve(response)
    }
  }
  subscribe('http.server.request.start', onRequestStart)
  return seen.promise
}

function httpGet(
  port: number,
  path: string,
  headers: Record<string, string> = {},
  method = 'GET'
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        path,
        method,
        headers: { host: `127.0.0.1:${port}`, ...headers }
      },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          body += chunk
        })
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
      }
    )
    req.on('error', reject)
    req.end()
  })
}

async function sendAndCloseAfterChunk(
  port: number,
  path: string,
  expectedChunk: string
): Promise<void> {
  // Listen before the request so the close is never missed.
  const serverSawClose = serverResponseFor(path).then((response) => once(response, 'close'))
  await new Promise<void>((resolve, reject) => {
    const socket = netConnect({ host: '127.0.0.1', port })
    let received = ''
    socket.on('error', reject)
    socket.on('connect', () => {
      socket.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`)
    })
    socket.on('data', (chunk) => {
      received += chunk.toString('utf8')
      if (received.includes(expectedChunk)) {
        socket.destroy()
      }
    })
    socket.once('close', () => resolve())
  })
  await serverSawClose
}

describe('serveLoopbackCallback', () => {
  it('resolves and closes the HTTP server when the browser tab closes before finish() completes', async () => {
    const listening = Promise.withResolvers<number>()
    const finishGate = Promise.withResolvers<string>()
    const controller = new AbortController()

    const flow = serveLoopbackCallback<string>({
      path: '/callback',
      timeoutMs: 5000,
      errors: ERRORS,
      signal: controller.signal,
      read: (url) => {
        const code = url.searchParams.get('code')
        return code ? { kind: 'accept', value: code } : { kind: 'stray', message: 'stray' }
      },
      onListening: (port) => {
        listening.resolve(port)
      },
      successPage: {
        received: '<html>received-part',
        finish: () => finishGate.promise
      }
    })

    const port = await listening.promise
    await sendAndCloseAfterChunk(port, '/callback?code=early-close', 'received-part')

    // Abort after acceptance must not reject the already-accepted flow.
    controller.abort()
    finishGate.resolve('<div>done-part</div></html>')

    const result = await Promise.race([
      flow,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('serveLoopbackCallback hung after early tab close')), 500)
      )
    ])
    expect(result).toBe('early-close')
    await waitForPortClosed(port)
  })

  it('closes the held loopback server when the browser closes early and answer() is called', async () => {
    const listening = Promise.withResolvers<number>()
    const heldPromise = serveHeldLoopbackCallback<string>({
      path: '/callback',
      timeoutMs: 5000,
      errors: ERRORS,
      read: (url) => ({ kind: 'accept', value: url.searchParams.get('code') ?? '' }),
      onListening: (port) => {
        listening.resolve(port)
      },
      hold: {
        received: '<html>held-received',
        pending: '<div>held-pending</div></html>',
        ms: 5000
      }
    })

    const port = await listening.promise
    await sendAndCloseAfterChunk(port, '/callback?code=held-early', 'held-received')
    const held = await heldPromise
    expect(held.value).toBe('held-early')
    held.answer('<div>held-finished</div></html>')
    await waitForPortClosed(port)
  })

  it('flushes the complete two-part outcome page before closing when the browser stays open and preserves HTTP guards', async () => {
    const listening = Promise.withResolvers<number>()
    const finishGate = Promise.withResolvers<string>()
    const flow = serveLoopbackCallback<string>({
      path: '/callback',
      timeoutMs: 5000,
      errors: ERRORS,
      read: (url) => {
        const code = url.searchParams.get('code')
        return code ? { kind: 'accept', value: code } : { kind: 'stray', message: 'stray' }
      },
      onListening: (port) => {
        listening.resolve(port)
      },
      successPage: {
        received: '<html>first-part-',
        finish: () => finishGate.promise
      }
    })

    const port = await listening.promise
    expect((await httpGet(port, '/callback', {}, 'POST')).status).toBe(405)
    expect((await httpGet(port, '/callback', { host: 'evil.example' })).status).toBe(421)
    expect((await httpGet(port, '/other')).status).toBe(404)
    expect((await httpGet(port, '/callback')).status).toBe(400)

    const accepted = serverResponseFor('/callback?code=full-body')
    const responsePromise = httpGet(port, '/callback?code=full-body')
    // Duplicate hit while the accepted response is held returns 410.
    await accepted
    expect((await httpGet(port, '/callback?code=dup')).status).toBe(410)

    const largeRest = `second-part-${'x'.repeat(32_768)}</html>`
    finishGate.resolve(largeRest)

    const [response, value] = await Promise.all([responsePromise, flow])
    expect(response.status).toBe(200)
    expect(response.body).toBe(`<html>first-part-${largeRest}`)
    expect(value).toBe('full-body')
    await waitForPortClosed(port)
  })
})
