import type { z } from 'zod'
import type { EnrollmentOAuthTarget } from '../../../../shared/fork-assistant/willy-provider-enrollment'
import { willyEnrollmentArgs } from '../../../../shared/fork-assistant/willy-provider-enrollment'
import type { BotToolSignInAttemptView } from '../../../../shared/bot-tool-sign-in'
import type { BotToolOAuthKey } from '../../../bots/tool-oauth/bot-tool-oauth'
import { getBotToolSignInBrowser } from '../../../bots/tool-oauth/bot-tool-sign-in-browser-slot'
import type { HostedToolEnrollment } from '../../../bots/tool-oauth/bot-tool-sign-in-attempts'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  willyEffectGuard,
  willyProviderCompletion
} from '../../../fork-assistant/willy-owner-authority'
import { InvalidArgumentError, type RpcContext } from '../core'
import { localEnrollmentOwner } from './verified-enrollment'

type Method = 'bots.tools.signIn.start' | 'mcpServers.signIn.start'

export function privateEnrollmentStatus({
  flowId,
  revision,
  expiresAt,
  state
}: BotToolSignInAttemptView) {
  return { flowId, revision, expiresAt, state, hostBrowser: true as const }
}

export async function prepareVerifiedToolEnrollment(
  context: RpcContext,
  method: Method,
  params: unknown,
  target: z.infer<typeof EnrollmentOAuthTarget>,
  resolve: () => Promise<(BotToolOAuthKey & { url: string }) | null>
) {
  const actor = forkCallerOf(context)
  const args = willyEnrollmentArgs(method, params)
  const owner = localEnrollmentOwner(context, method)
  const current = args && willyEffectGuard(actor, method, args)
  const open = getBotToolSignInBrowser()
  if (!owner || !current || !open) {
    throw new InvalidArgumentError(
      'Provider enrollment requires a verified local request and host browser.'
    )
  }
  const key = await resolve()
  if (key?.url !== target.url) {
    throw new InvalidArgumentError(
      'The configured tool or server differs from the enrollment target.'
    )
  }
  current()
  const settled = willyProviderCompletion(actor, method)
  const hosted: HostedToolEnrollment = {
    authorization: {
      target,
      current,
      assertTarget: async () => {
        const active = await resolve()
        current()
        if (
          active?.url !== key.url ||
          active.folder !== key.folder ||
          active.credentialId !== key.credentialId
        ) {
          throw new InvalidArgumentError('The tool enrollment target changed.')
        }
      }
    },
    open,
    settled: (failure) =>
      settled(
        failure ? 'failed' : 'succeeded',
        failure === 'denied'
          ? 'denied'
          : failure === 'expired'
            ? 'expired'
            : failure
              ? 'failed'
              : 'verified'
      )
  }
  return { owner, key, hosted }
}
