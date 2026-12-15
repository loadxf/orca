import { randomUUID } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import {
  ProviderCheckStart,
  ProviderCheckWait
} from '../../shared/rpc-contract/provider-check-params'
import { parseArgs, validateCommandAndFlags } from '../arguments/args'
import { dispatch } from '../dispatch/dispatch'
import { RuntimeClient } from '../runtime/client'
import { AUTH_COMMAND_SPECS } from '../specs/auth'

afterEach(() => vi.restoreAllMocks())

it('dispatches exact provider targets and a status ID without accepting provider proof', async () => {
  const client = new RuntimeClient('/unused', 5_000, null, null, 'orca')
  const flowId = randomUUID()
  const call = vi.spyOn(client, 'call').mockImplementation(async (method, params) => {
    switch (method) {
      case 'bots.providerCheck.start':
        ProviderCheckStart.parse(params)
        break
      case 'bots.providerCheck.wait':
        ProviderCheckWait.parse(params)
        break
      default:
        throw new Error('The CLI called a connection or proof route.')
    }
    return {
      id: 'request',
      ok: true,
      result: { flowId, revision: 1, state: 'pending' },
      _meta: { runtimeId: 'host' }
    }
  })
  vi.spyOn(process.stdout, 'write').mockReturnValue(true)
  const paths = AUTH_COMMAND_SPECS.map(({ path }) => path)
  const run = async (argv: string[]) => {
    const parsed = parseArgs(['auth', ...argv], paths, AUTH_COMMAND_SPECS)
    validateCommandAndFlags(AUTH_COMMAND_SPECS, parsed)
    await dispatch(parsed.commandPath, { client, flags: parsed.flags, cwd: '/unused', json: true })
  }
  await run(['check', '--provider', 'orca'])
  await run(['check', '--provider', 'google', '--target', 'exact@example.test'])
  await run(['check', '--provider', 'bot-tool', '--target', 'tool-name'])
  await run(['check', '--provider', 'mcp-server', '--target', 'server-id'])
  await run(['check-status', '--flow', flowId])
  await expect(run(['check', '--provider', 'orca', '--code', 'made-up'])).rejects.toThrow()
  expect(call.mock.calls).toEqual([
    ['bots.providerCheck.start', { provider: 'orca' }],
    ['bots.providerCheck.start', { provider: 'google', account: 'exact@example.test' }],
    ['bots.providerCheck.start', { provider: 'bot-tool', name: 'tool-name' }],
    ['bots.providerCheck.start', { provider: 'mcp-server', id: 'server-id' }],
    ['bots.providerCheck.wait', { flowId, afterRevision: 0 }]
  ])
})

it('passes only declared enrollment arguments and strips provider data from output', async () => {
  const client = new RuntimeClient('/unused', 5_000, null, null, 'orca')
  const flowId = randomUUID()
  const internal = randomUUID()
  const call = vi.spyOn(client, 'call').mockResolvedValue({
    id: 'request',
    ok: true,
    result: { flowId, phase: 'waiting', callback: internal },
    _meta: { runtimeId: 'host' }
  })
  const write = vi.spyOn(console, 'log').mockImplementation(() => {})
  const run = async (...argv: string[]) => {
    const parsed = parseArgs(
      ['auth', ...argv],
      AUTH_COMMAND_SPECS.map(({ path }) => path),
      AUTH_COMMAND_SPECS
    )
    validateCommandAndFlags(AUTH_COMMAND_SPECS, parsed)
    await dispatch(parsed.commandPath, { client, flags: parsed.flags, cwd: '/unused', json: true })
  }
  const target = [
    'enroll',
    '--provider',
    'orca',
    '--profile',
    'fixture-profile',
    '--user',
    'fixture-user',
    '--origin',
    'https://auth.example.test',
    '--client-id',
    'desktop',
    '--server-client-id',
    'server',
    '--scopes',
    'profile,openid'
  ]
  await run(...target)
  await run('enrollment-status', '--provider', 'orca', '--flow', flowId)
  await expect(run(...target, '--code', internal)).rejects.toThrow()
  expect(call.mock.calls).toEqual([
    [
      'orcaAccount.signIn.start',
      {
        approveInBrowser: true,
        switchAccount: false,
        enrollment: {
          profileId: 'fixture-profile',
          userId: 'fixture-user',
          origin: 'https://auth.example.test',
          clientId: 'desktop',
          serverClientId: 'server',
          scopes: ['openid', 'profile']
        }
      }
    ],
    ['orcaAccount.signIn.wait', { flowId, afterRevision: 0 }]
  ])
  const printed = write.mock.calls.flat().join(' ')
  expect(printed).toContain('waiting')
  expect(printed).not.toContain(internal)
})
