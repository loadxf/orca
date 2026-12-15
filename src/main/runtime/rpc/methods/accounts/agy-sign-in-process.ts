import { isAbsolute } from 'node:path'
import { acpHostBackendInput } from '../../../../acp/launch/acp-launch-command'
import { ANTIGRAVITY_LAUNCH_SPEC } from '../../../../antigravity/antigravity-acp-launch-spec'
import { getProfileUserDataPath } from '../../../../orca-profiles/profile-storage-paths'
import { agyGoogleSignInEnv } from '../../../../antigravity/antigravity-chat-credential'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import { getAntigravityAccountService } from '../../../../antigravity/native-account-host'
import { resolveHostStructuredAgentLaunchEnvironment } from '../../../agent-session/launch/structured-agent-launch-support'

export async function resolveAgySignInProcess(runtime: OrcaRuntimeService) {
  // A launch restore that began before this sign-in finishes writing before agy's login can.
  await (await getAntigravityAccountService({ runtime: 'host' })).settled()
  const settings = runtime.requireStore().getSettings()
  const shellEnv = await resolveHostStructuredAgentLaunchEnvironment('antigravity', settings)
  const input = await acpHostBackendInput(
    ANTIGRAVITY_LAUNCH_SPEC,
    shellEnv,
    getProfileUserDataPath(),
    settings
  )
  if (!input || !isAbsolute(input.command)) {
    throw new Error('agy is not installed on this host. Install it, then sign in again.')
  }
  return { command: input.command, env: agyGoogleSignInEnv(input.env, input.envToDelete) }
}
