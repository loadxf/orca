import { z } from 'zod'
import { willyEnrollmentArgs } from '../../shared/fork-assistant/willy-provider-enrollment'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'

const providers = {
  orca: 'orcaAccount.signIn',
  google: 'google.signIn',
  'bot-tool': 'bots.tools.signIn',
  'mcp-server': 'mcpServers.signIn'
} as const

const state = z.enum([
  'starting',
  'waiting',
  'finishing',
  'verifying',
  'done',
  'signedIn',
  'failed',
  'cancelled',
  'expired'
])
const status = z.object({
  flowId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/),
  state: state.optional(),
  phase: state.optional()
})

function route(
  ctx: HandlerContext,
  command: string
): { provider: keyof typeof providers; base: (typeof providers)[keyof typeof providers] } {
  rejectRemoteSelectionFlags(ctx.flags, `\`orca auth ${command}\` runs on the verified local host.`)
  const provider = ctx.flags.get('provider')
  if (
    provider !== 'orca' &&
    provider !== 'google' &&
    provider !== 'bot-tool' &&
    provider !== 'mcp-server'
  ) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Choose --provider orca, google, bot-tool, or mcp-server.'
    )
  }
  return { provider, base: providers[provider] }
}

function enrollmentTarget(ctx: HandlerContext, provider: keyof typeof providers) {
  const flag = (name: string) => ctx.flags.get(name)
  const list = (name: string) => {
    const value = flag(name)
    return typeof value === 'string' ? value.split(',').map((entry) => entry.trim()) : undefined
  }
  if (provider === 'orca') {
    return {
      switchAccount: flag('switch') === true,
      approveInBrowser: true,
      enrollment: {
        profileId: flag('profile'),
        userId: flag('user'),
        origin: flag('origin'),
        clientId: flag('client-id'),
        serverClientId: flag('server-client-id'),
        scopes: list('scopes')
      }
    }
  }
  if (provider === 'google') {
    return {
      account: flag('email'),
      services: list('services'),
      enrollment: { clientId: flag('client-id') }
    }
  }
  const enrollment = {
    url: flag('url'),
    issuer: flag('issuer'),
    resource: flag('resource'),
    scope: list('scopes')
  }
  return provider === 'bot-tool'
    ? { botId: flag('bot'), name: flag('name'), mode: 'routed', enrollment }
    : { id: flag('server'), mode: 'routed', enrollment }
}

async function printEnrollment(
  ctx: HandlerContext,
  provider: string,
  method: string,
  args: unknown
) {
  const response = await ctx.client.call<unknown>(method, args)
  const result = status.parse(response.result)
  const phase = result.state ?? result.phase ?? 'failed'
  const pending = ['starting', 'waiting', 'finishing', 'verifying'].includes(phase)
  printResult({ ...response, result: { flowId: result.flowId, state: phase } }, ctx.json, () =>
    pending
      ? `Provider enrollment ${phase}. Complete verification in the browser on this computer.\nRun orca auth enrollment-status --provider ${provider} --flow ${result.flowId} to check the result.`
      : `Provider enrollment ${phase}.`
  )
  if (phase === 'failed' || phase === 'cancelled' || phase === 'expired') {
    process.exitCode = 1
  }
}

export const AUTH_ENROLLMENT_HANDLERS: Record<string, CommandHandler> = {
  'auth enroll': async (ctx) => {
    const { provider, base } = route(ctx, 'enroll')
    const args = willyEnrollmentArgs(`${base}.start`, enrollmentTarget(ctx, provider))
    if (!args) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Name every enrollment target field. Run orca auth enroll --help for the provider arguments.'
      )
    }
    await printEnrollment(ctx, provider, `${base}.start`, args)
  },
  'auth enrollment-status': async (ctx) => {
    const { provider, base } = route(ctx, 'enrollment-status')
    const flowId = ctx.flags.get('flow')
    if (typeof flowId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(flowId)) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Provide the provider enrollment ID with --flow.'
      )
    }
    await printEnrollment(ctx, provider, `${base}.wait`, { flowId, afterRevision: 0 })
  }
}
