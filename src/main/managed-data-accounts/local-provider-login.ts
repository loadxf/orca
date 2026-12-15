import { spawnProcess } from '@orca/process-host'
import { mkdtemp, rm } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { tmpdir } from 'node:os'
import type { ManagedDataAccountProvider } from '../../shared/agent-accounts/managed-account-types'
import { hardenWindowsCredentialPath } from '../../shared/secure-storage/windows-credential-file-io'
import {
  resolveCliCommandAsync,
  withCliRuntimeOnPathAsync
} from '../../shared/shell/command-resolution/node-cli-command-async-resolution'
import { terminateClaudeProcess } from '../claude-accounts/sign-in/claude-login-process-termination'
import { buildWindowsHostInteractiveLoginSpawn } from '../providers/shell-launch/windows/windows-interactive-login-spawn'
import { providerLoginEnvironment } from '../providers/shell-launch/fresh-login-environment'
import type { ProviderEnrollmentEffect } from '../runtime/provider-browser-check'
import { getManagedDataAccountService } from './service'

export async function enrollManagedDataAccount(
  provider: ManagedDataAccountProvider,
  effect: ProviderEnrollmentEffect
): Promise<void> {
  if (process.platform !== 'win32') {
    throw new Error('Native enrollment requires Orca on Windows.')
  }
  const program = await resolveCliCommandAsync(provider === 'opencode' ? 'opencode2' : 'devin')
  if (!program || !isAbsolute(program)) {
    throw new Error('A supported provider executable was not found on this host.')
  }
  effect.beforeEffect()
  const directory = await mkdtemp(join(tmpdir(), 'orca-local-provider-enrollment-'))
  try {
    if (!(await hardenWindowsCredentialPath(directory, true))) {
      throw new Error('The provider staging directory could not be made private.')
    }
    const dataHome = join(directory, 'data')
    const env = providerLoginEnvironment('data')
    Object.assign(env, {
      XDG_DATA_HOME: dataHome,
      XDG_CONFIG_HOME: join(directory, 'config'),
      XDG_CACHE_HOME: join(directory, 'cache'),
      XDG_STATE_HOME: join(directory, 'state'),
      ...(provider === 'opencode'
        ? {
            OPENCODE_CONFIG_DIR: join(directory, 'config', 'opencode'),
            OPENCODE_AUTH_CONTENT: '',
            OPENCODE_DB: 'opencode.db'
          }
        : {})
    })
    await interactiveLogin(program, provider, directory, env, effect)
    effect.observeAccount?.({ credential: 'staged_only' })
    effect.beforeEffect()
    const service = getManagedDataAccountService()
    const state = await service.add(provider, dataHome, provider, effect.beforeEffect)
    const connectionId = state.activeAccountId ?? undefined
    effect.observeAccount?.({ credential: 'observed_persisted', connectionId })
    if (connectionId) {
      effect.checkAtCutoff?.(async () =>
        (await service.hasInstalledCredentialFile(provider, connectionId))
          ? { credential: 'observed_persisted', connectionId }
          : undefined
      )
    }
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 75 }).catch(() =>
      console.warn('[provider enrollment] Could not remove the private login staging directory.')
    )
  }
}

async function interactiveLogin(
  program: string,
  provider: ManagedDataAccountProvider,
  directory: string,
  env: NodeJS.ProcessEnv,
  effect: ProviderEnrollmentEffect
): Promise<void> {
  const args = [
    'auth',
    'login',
    provider === 'opencode' ? '--standalone' : '--force-manual-token-flow'
  ]
  const launch = buildWindowsHostInteractiveLoginSpawn(program, args)
  try {
    const launchEnv = await withCliRuntimeOnPathAsync(program, env)
    effect.beforeEffect()
    effect.providerStarted?.()
    const child = spawnProcess({
      program: launch.command,
      args: launch.args,
      cwd: directory,
      env: launchEnv,
      stdio: launch.stdio
    })
    const completion = Promise.withResolvers<boolean>()
    const onAbort = () => terminateClaudeProcess(child, launch, () => completion.resolve(false))
    effect.signal.addEventListener('abort', onAbort, { once: true })
    child.once('error', completion.reject)
    try {
      child.once('close', () => {
        if (!effect.signal.aborted) {
          completion.resolve(true)
        }
      })
      if (!(await completion.promise) || (await launch.readExitCode()) !== 0) {
        throw new Error('The provider sign-in did not finish successfully.')
      }
    } finally {
      effect.signal.removeEventListener('abort', onAbort)
    }
  } finally {
    await launch.cleanup()
  }
}
