import { createHash } from 'node:crypto'
import { readSharedAntigravityWindowsCredential } from '../../../../antigravity/native-windows-credentials'
import { antigravityUsesFileStoreAsync } from '../../../../antigravity/native-file-credentials'
import { runVerifiedAntigravitySignIn } from '../../../../antigravity/antigravity-chat-sign-in'
import { assertHostCredentialAuthority } from '../../../../antigravity/agy-launch-credential-authority'
import { fetchGoogleIdentity } from '../../../../antigravity/google-userinfo-identity'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import type { HostedSetupOutcome, ProviderEnrollmentEffect } from '../../../provider-browser-check'
import { resolveAgySignInProcess } from './agy-sign-in-process'
import { forgetAgyLogin } from './agy-login-change'

export async function enrollVerifiedAntigravity(
  runtime: OrcaRuntimeService,
  effect: ProviderEnrollmentEffect
): Promise<HostedSetupOutcome> {
  if (process.platform !== 'win32' || (await antigravityUsesFileStoreAsync(process.env))) {
    return 'failed'
  }
  let prior: Awaited<ReturnType<typeof readSharedAntigravityWindowsCredential>> | undefined
  let started = false
  let confirmedSlot = false
  const phase = await runVerifiedAntigravitySignIn(
    {
      agy: async () => {
        const invocation = await resolveAgySignInProcess(runtime)
        await assertHostCredentialAuthority(invocation.env)
        prior = await readSharedAntigravityWindowsCredential().catch(() => undefined)
        return invocation
      },
      beforeSignedIn: () => forgetAgyLogin(runtime)
    },
    {
      ...effect,
      providerStarted: () => {
        started = true
        effect.providerStarted?.()
      }
    },
    async (result) => {
      if (!started) {
        return
      }
      const current = await readSharedAntigravityWindowsCredential().catch(() => undefined)
      if (
        !current ||
        (result !== 'signedIn' && (prior === undefined || current.contents === prior?.contents))
      ) {
        return
      }
      const actual = await fetchGoogleIdentity(current.accessToken).catch(() => undefined)
      if (
        (await readSharedAntigravityWindowsCredential().catch(() => undefined))?.contents !==
        current.contents
      ) {
        return
      }
      confirmedSlot = true
      effect.observeAccount?.({ actual: actual?.subject, credential: 'observed_persisted' })
      const observedFingerprint = createHash('sha256').update(current.contents).digest('hex')
      const subject = actual?.subject
      effect.checkAtCutoff?.(async () => {
        const residual = await readSharedAntigravityWindowsCredential()
        if (!residual) {
          return { actual: subject, credential: 'observed_absent' }
        }
        return createHash('sha256').update(residual.contents).digest('hex') === observedFingerprint
          ? { actual: subject, credential: 'observed_persisted' }
          : undefined
      })
    }
  )
  return phase === 'signedIn' && confirmedSlot
    ? 'connected'
    : phase === 'expired'
      ? 'expired'
      : 'failed'
}
