import { randomUUID } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { parseArgs, validateCommandAndFlags } from '../arguments/args'
import { dispatch } from '../dispatch/dispatch'
import { RuntimeClient } from '../runtime/client'
import { AUTH_COMMAND_SPECS } from '../specs/auth'

afterEach(() => vi.restoreAllMocks())

it('transports a typed enrollment target and prints only the private status view', async () => {
  const client = new RuntimeClient('/unused', 5_000, null, null, 'orca')
  const flowId = randomUUID()
  const extra = randomUUID()
  const call = vi.spyOn(client, 'call').mockResolvedValue({
    id: 'fixture',
    ok: true,
    _meta: { runtimeId: 'fixture' },
    result: { flowId, state: 'waiting', extra }
  })
  const print = vi.spyOn(console, 'log').mockImplementation(() => {})
  const run = async (...args: string[]) => {
    const parsed = parseArgs(
      ['auth', ...args],
      AUTH_COMMAND_SPECS.map(({ path }) => path),
      AUTH_COMMAND_SPECS
    )
    validateCommandAndFlags(AUTH_COMMAND_SPECS, parsed)
    await dispatch(parsed.commandPath, { client, flags: parsed.flags, cwd: '/unused', json: true })
  }
  await expect(run('local-enroll', '--provider', 'codex', '--account', 'fixture')).rejects.toThrow(
    'matching target'
  )
  await expect(run('local-enroll', '--provider', 'codex', '--on', 'paired')).rejects.toThrow()
  await run('local-enroll', '--provider', 'codex', '--account', 'fixture', '--workspace', 'none')
  await run('local-enroll', '--provider', 'antigravity', '--account', 'fixture-subject')
  await run('local-enroll-status', '--flow', flowId, '--cancel')
  expect(call.mock.calls).toEqual([
    [
      'accounts.localEnroll',
      { provider: 'codex', target: { accountId: 'fixture', workspaceId: null } }
    ],
    ['accounts.localEnroll', { provider: 'antigravity', intendedAccount: 'fixture-subject' }],
    ['accounts.localEnrollStatus', { flowId, cancel: true }]
  ])
  expect(print.mock.calls.map(([output]) => JSON.parse(output).result)).toEqual([
    { flowId, state: 'waiting' },
    { flowId, state: 'waiting' },
    { flowId, state: 'waiting' }
  ])
})
