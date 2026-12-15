import { z } from 'zod'
import {
  willyHostedSetupArgs,
  type WillyHostedSetupMethod
} from '../../shared/fork-assistant/willy-hosted-setup'
import { HOSTED_PROVIDER_SETUP_RUNTIME_CAPABILITY } from '../../shared/remote-runtime/protocol/account-runtime-capabilities'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { assertHostCapability } from './host-sign-in-driver'

const status = z.object({
  flowId: z.uuid(),
  state: z.enum([
    'waiting',
    'connected',
    'provider_approval_required',
    'linked_without_install',
    'declined',
    'expired',
    'failed'
  ])
})

async function callSetup(ctx: HandlerContext, method: string, args: unknown) {
  rejectRemoteSelectionFlags(ctx.flags, 'Run hosted setup on the verified local host.')
  await assertHostCapability(
    ctx,
    HOSTED_PROVIDER_SETUP_RUNTIME_CAPABILITY,
    'This Orca host does not support the trusted hosted setup flow.'
  )
  const response = await ctx.client.call<unknown>(method, args)
  const result =
    method === 'bots.connect.start'
      ? z
          .object({
            ok: z.literal(true),
            value: status.omit({ flowId: true }).extend({ tripId: z.uuid() })
          })
          .transform(({ value }) => ({ flowId: value.tripId, state: value.state }))
          .parse(response.result)
      : status.parse(response.result)
  printResult({ ...response, result }, ctx.json, () => {
    if (result.state === 'waiting') {
      return `Waiting for the provider on this computer. Run orca auth setup-status --flow ${result.flowId}.`
    }
    if (result.state === 'provider_approval_required') {
      return 'This installation is waiting for approval from the provider’s administrator.'
    }
    if (result.state === 'linked_without_install') {
      return 'The account was linked. GitHub did not confirm an installation.'
    }
    return `Hosted setup ${result.state}.`
  })
  if (['declined', 'expired', 'failed', 'linked_without_install'].includes(result.state)) {
    process.exitCode = 1
  }
}

function setupTarget(ctx: HandlerContext): { method: WillyHostedSetupMethod; args: unknown } {
  const provider = ctx.flags.get('provider')
  const addAccess = ctx.flags.get('add-access') === true
  const switchAccount = ctx.flags.get('switch') === true
  const botId = ctx.flags.get('bot')
  const teamId = ctx.flags.get('team')
  const app = ctx.flags.get('app')
  const intendedAccount = ctx.flags.get('account')
  const workspace = ctx.flags.get('workspace')
  const intent = intendedAccount === undefined ? {} : { intendedAccount }
  if (
    (provider === 'github' || provider === 'linear' || provider === 'slack') &&
    !botId &&
    !teamId &&
    !app &&
    (!addAccess || provider === 'github') &&
    (workspace === undefined || (provider === 'github' && addAccess))
  ) {
    return {
      method: 'bots.connect.start',
      args: {
        ownerBrowser: true,
        source: provider,
        switchAccount,
        ...intent,
        ...(addAccess ? { addAccess: workspace === undefined ? {} : { workspace } } : {})
      }
    }
  }
  if (provider === 'slack-app' && !app && !addAccess && !switchAccount && workspace === undefined) {
    return { method: 'bots.slack.setUpApp', args: { ownerBrowser: true, botId, teamId, ...intent } }
  }
  if (
    provider === 'composio' &&
    !teamId &&
    !addAccess &&
    !switchAccount &&
    workspace === undefined
  ) {
    return { method: 'bots.composio.connect', args: { ownerBrowser: true, botId, app, ...intent } }
  }
  throw new RuntimeClientError(
    'invalid_argument',
    'Choose one provider and its matching setup arguments.'
  )
}

export const AUTH_HOSTED_SETUP_HANDLERS: Record<string, CommandHandler> = {
  'auth setup': async (ctx) => {
    const { method, args } = setupTarget(ctx)
    const parsed = willyHostedSetupArgs(method, args)
    if (!parsed) {
      throw new RuntimeClientError('invalid_argument', 'Name the required setup target fields.')
    }
    await callSetup(ctx, method, parsed)
  },
  'auth setup-status': async (ctx) => {
    const flow = z.uuid().safeParse(ctx.flags.get('flow')).data
    if (!flow) {
      throw new RuntimeClientError('invalid_argument', 'Provide the hosted setup ID with --flow.')
    }
    await callSetup(ctx, 'bots.connect.wait', { tripId: flow })
  }
}
