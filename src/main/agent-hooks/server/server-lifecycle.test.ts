import { request as httpRequest } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentHookServer } from './agent-hook-server'
import { buildBody, postHookEvent } from './testing/server.test-fixtures'

vi.mock('../../telemetry/client', () => ({ track: vi.fn() }))
vi.mock('../../telemetry/cohort-classifier', () => ({ getCohortAtEmit: () => ({}) }))

function sendRawPost(
  port: number,
  token: string,
  rawPath: string
): Promise<{ statusCode: number | undefined; rejections: unknown[] }> {
  return new Promise((resolve, reject) => {
    const rejections: unknown[] = []
    let settled = false
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: rawPath,
        headers: {
          'x-orca-agent-hook-token': token,
          connection: 'close'
        }
      },
      (res) => {
        res.resume()
        res.on('end', () => {
          finish({ statusCode: res.statusCode, rejections })
        })
      }
    )
    const onUnhandledRejection = (reason: unknown) => {
      rejections.push(reason)
      req.destroy()
      finish({ statusCode: undefined, rejections })
    }
    const finish = (outcome: { statusCode: number | undefined; rejections: unknown[] }) => {
      if (settled) {
        return
      }
      settled = true
      process.off('unhandledRejection', onUnhandledRejection)
      resolve(outcome)
    }
    process.on('unhandledRejection', onUnhandledRejection)
    req.on('error', (error) => {
      if (settled) {
        return
      }
      settled = true
      process.off('unhandledRejection', onUnhandledRejection)
      reject(error)
    })
    req.end()
  })
}

describe('AgentHookServerLifecycle malformed request URL handling', () => {
  let server: AgentHookServer
  let userDataPath: string

  beforeEach(async () => {
    userDataPath = mkdtempSync(join(tmpdir(), 'orca-hook-lifecycle-'))
    server = new AgentHookServer()
    await server.start({ env: 'production', userDataPath })
  })

  afterEach(() => {
    server.stop()
    rmSync(userDataPath, { recursive: true, force: true })
  })

  it('ends the response cleanly without unhandled rejections on malformed scheme-relative URLs', async () => {
    const env = server.buildPtyEnv()
    const port = Number(env.ORCA_AGENT_HOOK_PORT)
    const token = env.ORCA_AGENT_HOOK_TOKEN

    const malformed = await sendRawPost(port, token, '//bad:port/x')
    expect(malformed.rejections).toEqual([])
    expect(malformed.statusCode).toBe(400)

    const schemeRelative = await sendRawPost(port, token, '//evil.example/hook/claude')
    expect(schemeRelative.rejections).toEqual([])
    expect(schemeRelative.statusCode).toBe(400)

    // The listener stays healthy for valid requests afterwards.
    const valid = await postHookEvent(
      server,
      buildBody({ hook_event_name: 'SessionStart', session_id: 's-1', source: 'startup' })
    )
    expect(valid.status).toBe(204)
  })
})
