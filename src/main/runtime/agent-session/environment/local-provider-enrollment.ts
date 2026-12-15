import type { ProviderCliEnrollment } from '../../../../shared/rpc-contract/accounts/local-account-enrollment-params'
import type { ProviderEnrollmentEffect } from '../../provider-browser-check'
import type { RuntimeAccountServices } from './runtime-account-controller'

export async function enrollLocalProviderAccount(
  requireServices: () => RuntimeAccountServices,
  request: Exclude<ProviderCliEnrollment, { provider: 'antigravity' }>,
  effect: ProviderEnrollmentEffect
): Promise<void> {
  if (process.platform !== 'win32') {
    throw new Error('Native enrollment requires Orca on Windows.')
  }
  if (request.provider === 'claude') {
    await requireServices().claudeAccounts.enrollFromLocalRequest(effect, request.target)
  } else if (request.provider === 'codex') {
    await requireServices().codexAccounts.enrollFromLocalRequest(effect, request.target)
  } else {
    const { enrollManagedDataAccount } =
      await import('../../../managed-data-accounts/local-provider-login')
    await enrollManagedDataAccount(request.provider, effect)
  }
}
