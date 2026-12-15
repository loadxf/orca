import type * as LoginShell from '../startup/shell-environment/login-shell-environment'
import type * as ProviderCommands from '../codex-cli/command'
import type * as CliResolution from '../../shared/shell/command-resolution/node-cli-command-async-resolution'
import type * as ProcessHost from '@orca/process-host'
import { createHash, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type * as ChildProcess from 'node:child_process'
import type * as Os from 'node:os'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { createEmptyRateLimitState } from '../../shared/agent-usage/rate-limits/rate-limit-state-factory'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { LOCAL_ACCOUNT_ENROLL } from '../../shared/rpc-contract/accounts/local-account-enrollment-params'
import { setBotToolSignInBrowser } from '../bots/tool-oauth/bot-tool-sign-in-browser-slot'
import { ClaudeRuntimeAuthService } from '../claude-accounts/runtime-auth-service'
import { ClaudeAccountService } from '../claude-accounts/service'
import { claudeStateFile } from '../claude-accounts/sign-in/claude-account-folder'
import type { runClaudeCommandProcess } from '../claude-accounts/sign-in/claude-command-process'
import type { ClaudeProfileSetupJob } from '../claude-accounts/profiles/setup/claude-profile-setup-worker'
import { CodexAccountService } from '../codex-accounts/service'
import { CodexRuntimeHomeService } from '../codex-accounts/runtime-home-service'
import { getManagedDataAccountService } from '../managed-data-accounts/service'
import SyncDatabase from '../sqlite/sync-database'
import { RateLimitService } from '../rate-limits/service/rate-limit-service'
import { testState } from '../persistence/persistence-test-harness'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { ACCOUNT_METHODS } from '../runtime/rpc/methods/accounts/accounts'
import {
  assistantAskIpc,
  FOREMAN,
  profile,
  runtime,
  WILLY
} from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import {
  assistant,
  CODER,
  comment,
  ownerChat,
  recipient,
  scenario
} from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

vi.mock('node:os', async (original) => {
  const os = await original<typeof Os>()
  const { mkdtempSync } = await import('node:fs')
  const { join: joinPath } = await import('node:path')
  const home = mkdtempSync(joinPath(os.tmpdir(), 'orca-enrollment-home-'))
  return { ...os, homedir: () => home }
})

const { spawnLogin, wrapLogin } = vi.hoisted(() => ({ spawnLogin: vi.fn(), wrapLogin: vi.fn() }))
const dataSpawn = vi.hoisted(() => vi.fn())

vi.mock('@orca/process-host', async (original) => {
  const processHost = await original<typeof ProcessHost>()
  return {
    ...processHost,
    spawnProcess: (request: Parameters<typeof processHost.spawnProcess>[0]) =>
      request.program === 'synthetic-data-login'
        ? dataSpawn(request)
        : processHost.spawnProcess(request)
  }
})

vi.mock(
  '../../shared/shell/command-resolution/node-cli-command-async-resolution',
  async (original) => {
    const resolution = await original<typeof CliResolution>()
    return {
      ...resolution,
      resolveCliCommandAsync: (name: string) =>
        name === 'opencode2' || name === 'devin'
          ? Promise.resolve(`C:/fixture/${name}.exe`)
          : resolution.resolveCliCommandAsync(name)
    }
  }
)

vi.mock('node:child_process', async (original) => {
  const childProcess = await original<typeof ChildProcess>()
  return {
    ...childProcess,
    spawn: (
      command: string,
      ...args: Parameters<typeof childProcess.spawn> extends [string, ...infer Tail] ? Tail : never
    ) =>
      command === 'synthetic-codex-login'
        ? spawnLogin(...args)
        : childProcess.spawn(command, ...args)
  }
})

vi.mock('../providers/shell-launch/windows/windows-interactive-login-spawn', () => ({
  buildWindowsHostInteractiveLoginSpawn: wrapLogin
}))
vi.mock('../codex-cli/command', async (original) => ({
  ...(await original<typeof ProviderCommands>()),
  resolveCodexCommandAsync: async () => 'synthetic-codex'
}))
vi.mock('../startup/shell-environment/login-shell-environment', async (original) => ({
  ...(await original<typeof LoginShell>()),
  resolveLoginShellEnvironment: async () => ({})
}))
vi.mock('../claude-accounts/profiles/setup/claude-profile-setup-worker', async () => {
  const { provisionClaudeAccountProfile } =
    await import('../claude-accounts/profiles/setup/claude-profile-setup')
  return {
    runClaudeProfileSetupInWorker: (job: ClaudeProfileSetupJob) =>
      provisionClaudeAccountProfile({ ...job, installHooks: null })
  }
})

const flow = z.strictObject({ flowId: z.uuid(), state: z.literal('waiting') })
const email = 'account@example.test'
const organizationId = '46e7f85a-b432-4f6e-9e7a-bef0c3e8a131'

function bindAccounts(login: typeof runClaudeCommandProcess) {
  vi.stubEnv('ORCA_USER_DATA_PATH', testState.dir)
  profile.updateSettings({ agentStatusHooksEnabled: false })
  const usage = new RateLimitService()
  vi.spyOn(usage, 'refreshForClaudeAccountChange').mockResolvedValue(createEmptyRateLimitState())
  vi.spyOn(usage, 'refreshForCodexAccountChange').mockResolvedValue(createEmptyRateLimitState())
  const claudeAccounts = new ClaudeAccountService(
    profile,
    usage,
    new ClaudeRuntimeAuthService(profile),
    login
  )
  const codexAccounts = new CodexAccountService(
    profile,
    usage,
    new CodexRuntimeHomeService(profile)
  )
  runtime.setAccountServices({ claudeAccounts, codexAccounts, rateLimits: usage })
  setBotToolSignInBrowser(async () => {
    throw new Error('Use the native provider window.')
  })
  return codexAccounts
}

async function waitForFlow(flowId: string, state: string, session = WILLY) {
  await vi.waitFor(
    async () => {
      expect(await localCall('accounts.localEnrollStatus', { flowId }, session)).toMatchObject({
        ok: true,
        result: { flowId, state }
      })
    },
    { timeout: 5_000 }
  )
}

async function grant(args: unknown) {
  const sent = await localCall('orchestration.send', {
    from: formatOrcaSessionAddress(WILLY),
    to: 'bot:Foreman',
    chat: FOREMAN,
    type: 'handoff',
    subject: 'Enroll the named provider account',
    delegation: [{ action: LOCAL_ACCOUNT_ENROLL, args }]
  })
  expect(sent).toMatchObject({ ok: true })
  return z.object({ ownerGrantId: z.uuid() }).parse(sent.ok && sent.result).ownerGrantId
}

afterEach(() => {
  setBotToolSignInBrowser(null)
  vi.unstubAllEnvs()
})

describe.skipIf(process.platform !== 'win32')('verified local account enrollment', () => {
  it.each([false, true])(
    'publishes Claude only after its real enrollment returns (delegated: %s)',
    async (delegated) => {
      const { rig, delivered } = await scenario()
      const ready = Promise.withResolvers<void>()
      const auth = Promise.withResolvers<void>()
      const login = vi.fn<typeof runClaudeCommandProcess>(
        async (args, folder, _timeout, options) => {
          expect(args).toEqual(['auth', 'login', '--claudeai'])
          expect(options?.freshInteractiveSignIn).toBe(true)
          ready.resolve()
          await auth.promise
          writeFileSync(
            claudeStateFile(folder.windowsPath),
            JSON.stringify({
              oauthAccount: { emailAddress: email, organizationUuid: organizationId }
            })
          )
          return randomUUID()
        }
      )
      try {
        bindAccounts(login)
        const enroll = vi.spyOn(runtime, 'enrollLocalAccount')
        const args = {
          provider: 'claude',
          ...(delegated ? { target: { email, organizationId } } : {})
        }
        expect(await localCall(LOCAL_ACCOUNT_ENROLL, args, CODER)).toMatchObject({ ok: false })
        expect(await localCall(LOCAL_ACCOUNT_ENROLL, args)).toMatchObject({ ok: false })
        const request = await ownerChat(rig)
        let grantId: string | null = null
        if (delegated) {
          grantId = await grant(args)
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        }
        const session = delegated ? FOREMAN : WILLY
        const started = await localCall(LOCAL_ACCOUNT_ENROLL, args, session)
        const { flowId } = flow.parse(started.ok && started.result)
        await vi.waitFor(() => expect(enroll).toHaveBeenCalledTimes(1))
        await Promise.race([ready.promise, enroll.mock.results[0]?.value])
        expect(login).toHaveBeenCalledTimes(1)
        expect(profile.getSettings().claudeManagedAccounts).toHaveLength(0)
        expect(
          await localCall('accounts.localEnrollStatus', { flowId }, delegated ? WILLY : FOREMAN)
        ).toMatchObject({
          ok: false
        })
        auth.resolve()
        await waitForFlow(flowId, 'connected', session)
        expect(profile.getSettings().claudeManagedAccounts).toMatchObject([
          { email, organizationUuid: organizationId }
        ])
        expect(await localCall(LOCAL_ACCOUNT_ENROLL, args, session)).toMatchObject({ ok: false })
        expect(login).toHaveBeenCalledTimes(1)
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            request: createHash('sha256').update(request).digest('hex'),
            actor: delegated ? recipient.id : assistant.id,
            grantId,
            command: LOCAL_ACCOUNT_ENROLL,
            providerOutcome: 'verified',
            result: 'succeeded'
          })
        )
      } finally {
        auth.resolve()
        await rig.dispose()
      }
    }
  )

  it.each(['direct', 'connected', 'revoked', 'mismatch', 'cancelled', 'missing-result'] as const)(
    'keeps Codex in managed staging until the named grant can commit (%s)',
    async (outcome) => {
      const { rig, delivered } = await scenario()
      spawnLogin.mockReset()
      const passedToProvider = Promise.withResolvers<{ home: string; child: EventEmitter }>()
      const login = vi.fn<typeof runClaudeCommandProcess>()
      const codex = bindAccounts(login)
      wrapLogin.mockImplementation((_command, args) => {
        expect(args).toEqual(['-c', 'cli_auth_credentials_store="file"', 'login'])
        return {
          command: 'synthetic-codex-login',
          args,
          stdio: 'ignore',
          cleanup: async () => {},
          readExitCode: async () => (outcome === 'missing-result' ? null : 0)
        }
      })
      spawnLogin.mockImplementation((_args, options: { env: { CODEX_HOME: string } }) => {
        const events = new EventEmitter()
        const child = Object.assign(events, {
          stdout: null,
          stderr: null,
          exitCode: null,
          signalCode: null,
          kill: () => events.emit('close', 1)
        })
        passedToProvider.resolve({ child, home: options.env.CODEX_HOME })
        return child
      })
      try {
        const origin = await comment()
        await delivered(WILLY, origin.mailbox)
        const target = { accountId: 'provider-account', workspaceId: 'provider-workspace' }
        const direct = outcome === 'direct'
        const args = { provider: 'codex', ...(direct ? {} : { target }) }
        const session = direct ? WILLY : FOREMAN
        const grantId = direct ? null : await grant(args)
        if (!direct) {
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
          expect(
            await localCall(LOCAL_ACCOUNT_ENROLL, { provider: 'codex' }, FOREMAN)
          ).toMatchObject({ ok: false })
        }
        const network = await new RpcDispatcher({
          runtime,
          methods: ACCOUNT_METHODS,
          callerScope: { kind: 'runtime-paired', grants: [] }
        }).dispatch({
          id: randomUUID(),
          method: LOCAL_ACCOUNT_ENROLL,
          params: args,
          authToken: 'fixture'
        })
        expect(network).toMatchObject({ ok: false })
        const started = await localCall(LOCAL_ACCOUNT_ENROLL, args, session)
        const { flowId } = flow.parse(started.ok && started.result)
        await vi.waitFor(() => expect(spawnLogin).toHaveBeenCalled(), { timeout: 5_000 })
        const { child, home } = await passedToProvider.promise
        expect(profile.getSettings().codexManagedAccounts).toHaveLength(0)
        expect(codex.getPendingLoginUrl()).toBeNull()
        if (outcome === 'revoked' && grantId) {
          await assistantAskIpc()('willyDelegation', true, grantId)
        } else if (outcome === 'cancelled') {
          expect(
            await localCall('accounts.localEnrollStatus', { flowId, cancel: true }, FOREMAN)
          ).toMatchObject({ ok: true })
        } else {
          const claims = Buffer.from(
            JSON.stringify({
              email,
              'https://api.openai.com/auth': { workspace_account_id: target.workspaceId }
            })
          ).toString('base64url')
          writeFileSync(
            join(home, 'auth.json'),
            JSON.stringify({
              tokens: {
                id_token: `synthetic.${claims}.fixture`,
                account_id: outcome === 'mismatch' ? 'someone-else' : target.accountId
              }
            })
          )
          child.emit('close', 0)
        }
        const connected = direct || outcome === 'connected'
        await waitForFlow(
          flowId,
          connected
            ? 'connected'
            : outcome === 'cancelled'
              ? 'declined'
              : outcome === 'revoked'
                ? 'expired'
                : 'failed',
          session
        )
        const state = profile.getSettings()
        if (connected) {
          expect(state.codexManagedAccounts).toMatchObject([
            { email, providerAccountId: target.accountId, workspaceAccountId: target.workspaceId }
          ])
          expect(state.activeCodexManagedAccountId).toBe(state.codexManagedAccounts[0]?.id)
        } else {
          expect(state.codexManagedAccounts).toHaveLength(0)
        }
        expect(await localCall(LOCAL_ACCOUNT_ENROLL, args, session)).toMatchObject({ ok: false })
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            request: createHash('sha256').update(origin.root).digest('hex'),
            actor: direct ? assistant.id : recipient.id,
            grantId,
            command: LOCAL_ACCOUNT_ENROLL,
            result: connected ? 'succeeded' : 'failed'
          })
        )
      } finally {
        await rig.dispose()
      }
    }
  )

  it.each(['opencode', 'devin'] as const)(
    'starts %s in a private data home and imports only supported credentials',
    async (provider) => {
      const { rig } = await scenario()
      dataSpawn.mockReset()
      bindAccounts(vi.fn())
      wrapLogin.mockReturnValue({
        command: 'synthetic-data-login',
        args: [],
        stdio: 'ignore',
        readExitCode: async () => 0,
        cleanup: async () => {}
      })
      const staged = Promise.withResolvers<{ home: string; process: EventEmitter }>()
      dataSpawn.mockImplementation(({ env }: { env: { XDG_DATA_HOME: string } }) => {
        const child = new EventEmitter()
        staged.resolve({ home: env.XDG_DATA_HOME, process: child })
        return child
      })
      try {
        await ownerChat(rig)
        const badScope = await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          type: 'handoff',
          subject: 'Cannot delegate an unidentified data account',
          delegation: [{ action: LOCAL_ACCOUNT_ENROLL, args: { provider } }]
        })
        expect(badScope).toMatchObject({ ok: false })
        const pending = await localCall(LOCAL_ACCOUNT_ENROLL, { provider })
        const { flowId } = flow.parse(pending.ok && pending.result)
        await vi.waitFor(() => expect(dataSpawn).toHaveBeenCalled())
        const { home, process: child } = await staged.promise
        expect(home).toContain('orca-local-provider-enrollment-')
        expect(getManagedDataAccountService().list(provider).accounts).toHaveLength(0)
        mkdirSync(join(home, provider), { recursive: true })
        if (provider === 'devin') {
          writeFileSync(
            join(home, provider, 'credentials.toml'),
            `windsurf_api_key = "${randomUUID()}"\n`
          )
        } else {
          const db = new SyncDatabase(join(home, provider, 'opencode.db'))
          try {
            db.exec(
              'CREATE TABLE session (id TEXT); CREATE TABLE credential (integration_id TEXT, value TEXT)'
            )
            db.prepare('INSERT INTO credential VALUES (?, ?)').run(
              'fixture-integration',
              JSON.stringify({ type: 'api', key: randomUUID() })
            )
          } finally {
            db.close()
          }
        }
        child.emit('close', 0)
        await waitForFlow(flowId, 'connected')
        expect(getManagedDataAccountService().list(provider)).toMatchObject({
          accounts: [
            {
              label: provider,
              integrations: [provider === 'devin' ? 'devin' : 'fixture-integration']
            }
          ],
          activeAccountId: expect.any(String)
        })
        expect(readAsks()).toHaveLength(0)
      } finally {
        await rig.dispose()
      }
    }
  )
})
