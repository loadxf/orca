import { defineMethod, InvalidArgumentError } from '../../core'
import {
  LOCAL_ACCOUNT_ENROLL,
  LOCAL_ACCOUNT_ENROLL_STATUS,
  LocalAccountEnrollmentFlowParams,
  LocalAccountEnrollmentParams
} from '../../../../../shared/rpc-contract/accounts/local-account-enrollment-params'
import { startVerifiedHostedSetup, verifiedHostedSetupStatus } from '../verified-hosted-setup'
import { enrollLocalCredential } from './local-credential-enrollment'
import { enrollVerifiedAntigravity } from './verified-antigravity-enrollment'

export const LOCAL_ACCOUNT_ENROLLMENT_METHODS = [
  defineMethod({
    name: LOCAL_ACCOUNT_ENROLL,
    permission: 'accounts-admin',
    params: LocalAccountEnrollmentParams,
    handler: (params, ctx) =>
      startVerifiedHostedSetup(ctx, LOCAL_ACCOUNT_ENROLL, params, async (effect) => {
        if (params.provider === 'antigravity') {
          return enrollVerifiedAntigravity(ctx.runtime, effect)
        }
        if (
          params.provider === 'claude' ||
          params.provider === 'codex' ||
          params.provider === 'opencode' ||
          params.provider === 'devin'
        ) {
          await ctx.runtime.enrollLocalAccount(params, effect)
          return 'connected'
        }
        return enrollLocalCredential(ctx, params, effect)
      })
  }),
  defineMethod({
    name: LOCAL_ACCOUNT_ENROLL_STATUS,
    permission: 'accounts-admin',
    params: LocalAccountEnrollmentFlowParams,
    handler: ({ flowId, cancel }, ctx) => {
      const view = verifiedHostedSetupStatus(ctx, flowId, 'local', cancel)
      if (!view) {
        throw new InvalidArgumentError('This local enrollment is unavailable.')
      }
      return view
    }
  })
]
