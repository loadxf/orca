import { randomUUID } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { parseArgs, validateCommandAndFlags } from '../arguments/args'
import { dispatch } from '../dispatch/dispatch'
import { RuntimeClient } from '../runtime/client'
import { AUTH_COMMAND_SPECS } from '../specs/auth'

afterEach(() => vi.restoreAllMocks())

it('does not call a legacy setup route before the local runtime advertises hosted setup', async () => {
  const client = new RuntimeClient('/unused', 5_000, null, null, 'orca')
  const tripId = randomUUID()
  const hidden = randomUUID()
  let supported = false
  const call = vi.spyOn(client, 'call').mockImplementation(async (method) => ({
    id: 'request',
    ok: true,
    _meta: { runtimeId: 'host' },
    result:
      method === 'status.get'
        ? { capabilities: supported ? ['accounts.hosted-provider-setup.v1'] : [] }
        : method === 'bots.connect.start'
          ? { ok: true, value: { tripId, state: 'waiting', authorizeUrl: hidden } }
          : { flowId: tripId, state: 'connected', callback: hidden }
  }))
  const print = vi.spyOn(console, 'log').mockImplementation(() => {})
  const run = async (...argv: string[]) => {
    const parsed = parseArgs(
      ['auth', ...argv],
      AUTH_COMMAND_SPECS.map(({ path }) => path),
      AUTH_COMMAND_SPECS
    )
    validateCommandAndFlags(AUTH_COMMAND_SPECS, parsed)
    await dispatch(parsed.commandPath, { client, flags: parsed.flags, cwd: '/unused', json: true })
  }
  const setup = [
    'setup',
    '--provider',
    'github',
    '--add-access',
    '--workspace',
    'fixture-org',
    '--account',
    'fixture-user'
  ]
  await expect(run(...setup)).rejects.toThrow('does not support')
  expect(call.mock.calls.map(([method]) => method)).toEqual(['status.get'])
  supported = true
  await run(...setup)
  await run('setup-status', '--flow', tripId)
  expect(call.mock.calls.filter(([method]) => method !== 'status.get')).toEqual([
    [
      'bots.connect.start',
      {
        ownerBrowser: true,
        source: 'github',
        switchAccount: false,
        addAccess: { workspace: 'fixture-org' },
        intendedAccount: 'fixture-user'
      }
    ],
    ['bots.connect.wait', { tripId }]
  ])
  expect(print.mock.calls.flat().join(' ')).toContain('connected')
  expect(print.mock.calls.flat().join(' ')).not.toContain(hidden)
})
