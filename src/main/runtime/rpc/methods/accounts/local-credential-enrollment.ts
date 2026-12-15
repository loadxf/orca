import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { lazyZodSchema } from '../../../../../shared/schema/lazy-zod-schema'
import {
  LOCAL_CREDENTIAL_DISMISS,
  LOCAL_CREDENTIAL_PROMPT,
  LOCAL_CREDENTIAL_REPLY
} from '../../../../../shared/agent-accounts/local-enrollment-prompt'
import {
  JiraCredentialEnrollmentSite,
  type CredentialEnrollment
} from '../../../../../shared/rpc-contract/accounts/local-account-enrollment-params'
import { connectBitbucket } from '../../../../bitbucket/credential-connection'
import { forkCallerOf } from '../../../../fork-bots/fork-caller'
import { connect as connectJira } from '../../../../jira/client'
import { connectLinearCredential } from '../../../../linear/accounts/linear-account-client'
import { getRuntimeDesktopSurface } from '../../../construction/runtime-desktop-surface'
import type { HostedSetupOutcome, ProviderEnrollmentEffect } from '../../../provider-browser-check'
import type { RpcContext } from '../../core'

const credentials = lazyZodSchema(() =>
  z.strictObject({
    token: z
      .string()
      .trim()
      .min(1)
      .max(16_384)
      .regex(/^[^\r\n]+$/),
    email: z.email().max(320).optional(),
    site: JiraCredentialEnrollmentSite.optional()
  })
)

export async function enrollLocalCredential(
  context: RpcContext,
  request: CredentialEnrollment,
  effect: ProviderEnrollmentEffect
): Promise<HostedSetupOutcome> {
  const desktop = getRuntimeDesktopSurface()
  const windowId = desktop.trustedWindowId?.()
  const actor = forkCallerOf(context)
  if (windowId == null || actor.kind !== 'bot') {
    return 'failed'
  }
  const actorName =
    context.runtime.bots.list().find(({ id }) => id === actor.botId)?.name ?? actor.botId
  effect.beforeEffect()
  const promptId = randomUUID()
  const site = request.provider === 'jira' ? request.target?.site : undefined
  try {
    const reply = await desktop.requestRenderer<{ requestId: string; credentials: unknown }>(
      windowId,
      {
        channel: LOCAL_CREDENTIAL_PROMPT,
        replyChannel: LOCAL_CREDENTIAL_REPLY,
        payload: { promptId, provider: request.provider, actorName, site },
        timeoutMs: 10 * 60_000,
        timeoutMessage: 'Local credential entry expired.',
        mainFrameOnly: true,
        signal: effect.signal
      }
    )
    effect.beforeEffect()
    if (reply.credentials === null) {
      return 'declined'
    }
    const input = credentials.safeParse(reply.credentials).data
    if (!input) {
      return 'failed'
    }
    switch (request.provider) {
      case 'linear':
        if (input.email || input.site) {
          return 'failed'
        }
        return (await connectLinearCredential(input.token, { ...effect, target: request.target }))
          .ok
          ? 'connected'
          : 'failed'
      case 'jira':
        if (!input.email || !input.site || (site && site !== input.site)) {
          return 'failed'
        }
        return (
          await connectJira(
            { siteUrl: input.site, email: input.email, apiToken: input.token, authType: 'cloud' },
            { beforeEffect: effect.beforeEffect, accountId: request.target?.accountId }
          )
        ).ok
          ? 'connected'
          : 'failed'
      case 'bitbucket':
        if (!input.email || input.site) {
          return 'failed'
        }
        return (
          await connectBitbucket(
            { authMode: 'basic', email: input.email, apiToken: input.token },
            { beforeEffect: effect.beforeEffect, accountId: request.target?.accountId }
          )
        ).ok
          ? 'connected'
          : 'failed'
    }
  } finally {
    desktop.sendToWindow(windowId, LOCAL_CREDENTIAL_DISMISS, promptId)
  }
}
