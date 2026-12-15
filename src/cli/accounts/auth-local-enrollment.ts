import { z } from 'zod'
import {
  LOCAL_ACCOUNT_ENROLL,
  LOCAL_ACCOUNT_ENROLL_STATUS,
  LocalAccountEnrollmentFlowParams,
  LocalAccountEnrollmentParams
} from '../../shared/rpc-contract/accounts/local-account-enrollment-params'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'

async function callLocalEnrollment(ctx: HandlerContext, method: string, args: unknown) {
  rejectRemoteSelectionFlags(ctx.flags, 'Start and check enrollment on the verified local host.')
  const response = await ctx.client.call<unknown>(method, args)
  const result = z
    .object({
      flowId: z.uuid(),
      state: z.enum(['waiting', 'connected', 'declined', 'expired', 'failed'])
    })
    .parse(response.result)
  printResult({ ...response, result }, ctx.json, () =>
    result.state === 'waiting'
      ? `Finish enrollment in the provider window. Run orca auth local-enroll-status --flow ${result.flowId}.`
      : `Local enrollment ${result.state}.`
  )
  if (result.state !== 'waiting' && result.state !== 'connected') {
    process.exitCode = 1
  }
}

export const AUTH_LOCAL_ENROLLMENT_HANDLERS: Record<string, CommandHandler> = {
  'auth local-enroll': async (ctx) => {
    const provider = ctx.flags.get('provider')
    const email = ctx.flags.get('email')
    const organization = ctx.flags.get('organization')
    const account = ctx.flags.get('account')
    const workspace = ctx.flags.get('workspace')
    const site = ctx.flags.get('site')
    let args: unknown
    if (
      provider === 'claude' &&
      account === undefined &&
      workspace === undefined &&
      site === undefined
    ) {
      args = {
        provider,
        target:
          email === undefined && organization === undefined
            ? undefined
            : { email, organizationId: organization === 'none' ? null : organization }
      }
    } else if (
      provider === 'codex' &&
      email === undefined &&
      organization === undefined &&
      site === undefined
    ) {
      args = {
        provider,
        target:
          account === undefined && workspace === undefined
            ? undefined
            : { accountId: account, workspaceId: workspace === 'none' ? null : workspace }
      }
    } else if (
      provider === 'linear' &&
      email === undefined &&
      workspace === undefined &&
      site === undefined
    ) {
      args = {
        provider,
        target:
          organization === undefined && account === undefined
            ? undefined
            : { organizationId: organization, userId: account }
      }
    } else if (
      provider === 'jira' &&
      email === undefined &&
      organization === undefined &&
      workspace === undefined
    ) {
      args = {
        provider,
        target:
          site === undefined && account === undefined ? undefined : { site, accountId: account }
      }
    } else if (
      provider === 'bitbucket' &&
      email === undefined &&
      site === undefined &&
      organization === undefined &&
      workspace === undefined
    ) {
      args = { provider, target: account === undefined ? undefined : { accountId: account } }
    } else if (
      (provider === 'antigravity' || provider === 'opencode' || provider === 'devin') &&
      [email, organization, workspace, site].every((value) => value === undefined)
    ) {
      args = { provider, intendedAccount: account }
    }
    const params = LocalAccountEnrollmentParams.safeParse(args).data
    if (!params) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Choose a provider with matching target flags.'
      )
    }
    await callLocalEnrollment(ctx, LOCAL_ACCOUNT_ENROLL, params)
  },
  'auth local-enroll-status': async (ctx) => {
    const params = LocalAccountEnrollmentFlowParams.safeParse({
      flowId: ctx.flags.get('flow'),
      cancel: ctx.flags.get('cancel')
    }).data
    if (!params) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Provide the local enrollment ID with --flow.'
      )
    }
    await callLocalEnrollment(ctx, LOCAL_ACCOUNT_ENROLL_STATUS, params)
  }
}
