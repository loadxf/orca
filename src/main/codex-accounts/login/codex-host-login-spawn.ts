import { buildWindowsHostInteractiveLoginSpawn } from '../../providers/shell-launch/windows/windows-interactive-login-spawn'
import { withCliRuntimeOnPathAsync } from '../../../shared/shell/command-resolution/node-cli-command-async-resolution'
import { resolveCodexCommandAsync } from '../../codex-cli/command'
import { getSpawnArgsForWindows } from '../../../shared/shell/launch/windows-batch-spawn'
import type { WindowsHostInteractiveLoginSpawn } from '../../providers/shell-launch/windows/windows-interactive-login-spawn'
import { providerLoginEnvironment } from '../../providers/shell-launch/fresh-login-environment'

export async function createCodexHostLoginSpawn(
  managedHomePath: string,
  deviceAuth: boolean,
  freshInteractiveSignIn = false
): Promise<{
  command: string
  args: string[]
  env: NodeJS.ProcessEnv
  codexCommand: string
  interactiveLogin: WindowsHostInteractiveLoginSpawn | null
}> {
  const codexCommand = await resolveCodexCommandAsync()
  const loginArgs = ['login']
  if (deviceAuth) {
    loginArgs.push('--device-auth')
  } else if (freshInteractiveSignIn) {
    // A copied profile may prefer the OS keyring. Keep this login in its own managed home.
    loginArgs.unshift('-c', 'cli_auth_credentials_store="file"')
  }
  // Windows login needs a console to read paste-code and device-auth prompts.
  const interactiveLogin =
    process.platform === 'win32'
      ? buildWindowsHostInteractiveLoginSpawn(codexCommand, loginArgs)
      : null
  const { spawnCmd, spawnArgs } = interactiveLogin
    ? { spawnCmd: interactiveLogin.command, spawnArgs: interactiveLogin.args }
    : getSpawnArgsForWindows(codexCommand, loginArgs)
  const env = freshInteractiveSignIn ? providerLoginEnvironment('codex') : { ...process.env }
  env.CODEX_HOME = managedHomePath
  return {
    command: spawnCmd,
    args: spawnArgs,
    env: await withCliRuntimeOnPathAsync(codexCommand, env),
    codexCommand,
    interactiveLogin
  }
}
