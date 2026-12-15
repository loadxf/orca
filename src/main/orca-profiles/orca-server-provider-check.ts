import type { ProviderBrowserCheck } from '../runtime/provider-browser-check'
import type { ProviderCheckOutcome } from '../../shared/rpc-contract/provider-check-params'
import { getOrcaCloudAuthConfig } from './cloud-auth/profile-cloud-auth-config'
import { cloudConnectLinkEpoch } from './cloud-auth/profile-cloud-connect-attempts'
import {
  closeServerSignInRequest,
  startServerSignInRequest
} from './orca-cloud-server-sign-in-requests'
import {
  awaitServerSignInApproval,
  ServerSignInApprovalError
} from './orca-server-sign-in-approval'
import {
  isOnOrigin,
  serverSignInBinding,
  type OrcaServerSignInDeps
} from './orca-server-sign-in-run'

/** Lets the cloud finish its approval check, then discards the code before an account exchange. */
export async function verifyServerSignIn(
  deps: OrcaServerSignInDeps,
  check: ProviderBrowserCheck
): Promise<ProviderCheckOutcome> {
  const state = getOrcaCloudAuthConfig(deps.env)
  if (!state.configured || !deps.showVerificationCode) {
    return 'failed'
  }
  const epoch = cloudConnectLinkEpoch()
  const { config } = state
  if (!config.scope.split(/\s+/).includes('openid')) {
    return 'failed'
  }
  check.beforeEffect()
  const { binding } = await serverSignInBinding(deps, config)
  const isSuperseded = () =>
    cloudConnectLinkEpoch() !== epoch ||
    deps.account.getAuthStatus().activeProfileId !== binding.localProfileId
  if (isSuperseded()) {
    return 'failed'
  }
  check.beforeEffect()
  const request = await (deps.startRequest ?? startServerSignInRequest)(
    config,
    { ...binding, scope: 'openid' },
    check.signal
  )
  try {
    if (
      !isOnOrigin(request.verificationUrl, new URL(config.authorizeEndpoint).origin) ||
      isSuperseded()
    ) {
      return 'failed'
    }
    check.beforeEffect()
    if (!deps.showVerificationCode(request.userCode)) {
      return 'failed'
    }
    await check.open(request.verificationUrl)
    await awaitServerSignInApproval({
      config,
      request,
      signal: check.signal,
      isSuperseded,
      deps: deps.approval
    })
    return 'returned'
  } catch (error) {
    if (error instanceof ServerSignInApprovalError) {
      return error.outcome
    }
    return 'failed'
  } finally {
    await (deps.closeRequest ?? closeServerSignInRequest)(config, request)
  }
}
