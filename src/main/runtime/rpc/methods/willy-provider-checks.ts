import {
  ProviderCheckStart,
  ProviderCheckWait,
  type ProviderCheckOutcome,
  type ProviderCheckStatus,
  type ProviderCheckTarget
} from '../../../../shared/rpc-contract/provider-check-params'
import { botHomeFolder } from '../../../bots/bot-home'
import {
  checkBotToolProvider,
  ownToolProviderCheckTarget
} from '../../../bots/tool-oauth/bot-tool-provider-check'
import { getBotToolSignInBrowser } from '../../../bots/tool-oauth/bot-tool-sign-in-browser-slot'
import { resolveGoogleConnect } from '../../../google/google-connect-slot'
import { mcpServerProviderCheckTarget } from '../../../mcp-servers/mcp-host-list-sign-in'
import { resolveOrcaServerSignIn } from '../../../orca-profiles/orca-server-sign-in-slot'
import {
  willyAuthority,
  willyEffectGuard,
  willyProviderCompletion
} from '../../../fork-assistant/willy-owner-authority'
import {
  localProviderCheckActor,
  PROVIDER_CHECK
} from '../../../fork-assistant/willy-provider-check'
import { CallerOwnedSignInFlows } from '../../caller-owned-sign-in-flows'
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { CallerOwnedSignInStatus } from '../../caller-owned-sign-in-contract'
import type { ProviderBrowserCheck } from '../../provider-browser-check'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'

type Provider = ProviderCheckTarget['provider']
type Result = { outcome: ProviderCheckOutcome }
type Run = (check: Pick<ProviderBrowserCheck, 'signal'> & { opened: () => void }) => Promise<Result>

type Checks = CallerOwnedSignInFlows<Provider, true, never, Result, Run>
const byRuntime = new WeakMap<OrcaRuntimeService, Checks>()

function checksOf(runtime: OrcaRuntimeService): Checks {
  let checks = byRuntime.get(runtime)
  if (!checks) {
    checks = new CallerOwnedSignInFlows(
      async (_provider, channel, run) => {
        if (!run) {
          throw new Error('No provider check was admitted.')
        }
        return run({ signal: channel.signal, opened: () => channel.onPrompt(true) })
      },
      {
        acceptsPrompt: () => true,
        acceptsCode: () => false,
        describeFailure: () => ({ error: 'The provider check failed.' }),
        busyMessage: 'A provider check is already running on this computer.',
        ownerSilenceMs: 11 * 60_000
      }
    )
    byRuntime.set(runtime, checks)
  }
  return checks
}

function status(flow: CallerOwnedSignInStatus<Provider, true, Result>): ProviderCheckStatus {
  return {
    flowId: flow.flowId,
    revision: flow.revision,
    provider: flow.provider,
    state:
      flow.outcome ??
      (flow.phase === 'starting' ? 'starting' : flow.phase === 'waiting' ? 'pending' : 'failed')
  }
}

async function runCheck(
  target: ProviderCheckTarget,
  context: RpcContext,
  botId: string,
  check: ProviderBrowserCheck
): Promise<ProviderCheckOutcome> {
  switch (target.provider) {
    case 'orca': {
      const server = await resolveOrcaServerSignIn()
      return server ? server.verifyInBrowser(check) : 'failed'
    }
    case 'google': {
      const google = await resolveGoogleConnect()
      return google ? google.verifyIdentityInBrowser(target.account, check) : 'failed'
    }
    case 'bot-tool':
      return checkBotToolProvider(async () => {
        const bot = context.runtime.bots.list().find(({ id }) => id === botId)
        return bot ? ownToolProviderCheckTarget(botHomeFolder(bot), target.name) : null
      }, check)
    case 'mcp-server':
      return checkBotToolProvider(() => mcpServerProviderCheckTarget(target.id), check)
  }
}

const needsLocalWilly = () =>
  new InvalidArgumentError('A provider check requires Willy’s verified local owner request.')

export const WILLY_PROVIDER_CHECK_METHODS = [
  defineMethod({
    name: 'bots.providerCheck.start',
    permission: 'workspace',
    params: ProviderCheckStart,
    handler: (target, context) => {
      const actor = localProviderCheckActor(context)
      if (!actor || willyAuthority(actor, PROVIDER_CHECK)?.grantId !== null) {
        throw needsLocalWilly()
      }
      const beforeEffect = willyEffectGuard(actor, PROVIDER_CHECK, target)
      const open = getBotToolSignInBrowser()
      if (!beforeEffect || !open) {
        throw new Error('This host cannot open a trusted provider browser.')
      }
      const checks = checksOf(context.runtime)
      if (checks.activeFlow()) {
        throw new InvalidArgumentError('A provider check is already running on this computer.')
      }
      const settled = willyProviderCompletion(actor, PROVIDER_CHECK)
      beforeEffect()
      return status(
        checks.start(actor.sessionId, target.provider, async ({ signal, opened }) => {
          const outcome = await runCheck(target, context, actor.botId, {
            signal,
            beforeEffect,
            open: async (address) => {
              signal.throwIfAborted()
              beforeEffect()
              const url = new URL(address)
              if (url.protocol !== 'https:' || url.username || url.password) {
                throw new Error('The provider did not return a secure browser URL.')
              }
              await open(url.href)
              opened()
            }
          }).catch((): ProviderCheckOutcome => 'failed')
          await settled(
            outcome === 'verified' || outcome === 'returned' ? 'succeeded' : 'failed',
            outcome
          )
          return { outcome }
        })
      )
    }
  }),
  defineMethod({
    name: 'bots.providerCheck.wait',
    permission: 'workspace',
    params: ProviderCheckWait,
    handler: async ({ flowId, afterRevision }, context) => {
      const actor = localProviderCheckActor(context)
      if (!actor) {
        throw needsLocalWilly()
      }
      return status(
        await checksOf(context.runtime).wait(actor.sessionId, flowId, afterRevision, context.signal)
      )
    }
  })
] as const
