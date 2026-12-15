import type { z } from 'zod'
import type { EnrollmentOAuthTarget } from '../../../shared/fork-assistant/willy-provider-enrollment'
import type { BotToolAuthServer } from './bot-tool-oauth-discovery'
import { BotToolSignInError } from './bot-tool-oauth'

export type BotToolEnrollment = {
  target: z.infer<typeof EnrollmentOAuthTarget>
  current: () => void
  assertTarget: () => Promise<void>
}

export async function assertEnrollmentProvider(
  enrollment: BotToolEnrollment,
  server: BotToolAuthServer,
  scope?: string
): Promise<void> {
  const { target } = enrollment
  const actualScope = [...new Set(scope?.split(/\s+/) ?? [])].sort()
  const endpoints = [
    server.metadata.authorization_endpoint,
    server.metadata.token_endpoint,
    server.metadata.registration_endpoint
  ].filter((url) => url !== undefined)
  if (
    server.issuer !== target.issuer ||
    server.resource !== target.resource ||
    JSON.stringify(actualScope) !== JSON.stringify(target.scope) ||
    endpoints.some((url) => new URL(url).origin !== new URL(target.issuer).origin)
  ) {
    throw new BotToolSignInError('refused')
  }
  await enrollment.assertTarget()
}
