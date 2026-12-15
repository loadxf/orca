import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { CONNECTOR_CONNECT_SOURCES } from '../connectors/connector-cloud-contract'
import { COMPOSIO_SETUP_STARTED_FROM } from '../rpc-contract/bots-composio-params'
import { ProviderAccountIdentifier } from './provider-account-reconciliation'
import { GITHUB_LOGIN_PATTERN } from '../connector-bot-github-contract'

const slug = () => z.string().regex(/^[a-z0-9][a-z0-9_-]{0,99}$/)
const ComposioHostedApp = lazyZodSchema(() =>
  z.strictObject({
    ownerBrowser: z.literal(true),
    botId: z.uuid(),
    app: slug(),
    intendedAccount: ProviderAccountIdentifier.optional()
  })
)

const methods = {
  'bots.connect.start': lazyZodSchema(() =>
    z
      .strictObject({
        ownerBrowser: z.literal(true),
        source: z.enum(CONNECTOR_CONNECT_SOURCES),
        switchAccount: z.boolean(),
        addAccess: z
          .strictObject({ workspace: z.string().regex(GITHUB_LOGIN_PATTERN).optional() })
          .optional(),
        intendedAccount: ProviderAccountIdentifier.optional()
      })
      .refine((request) => !request.addAccess || request.source === 'github')
  ),
  'bots.slack.setUpApp': lazyZodSchema(() =>
    z.strictObject({
      ownerBrowser: z.literal(true),
      botId: z.uuid(),
      teamId: z.string().regex(/^T[A-Z0-9]{1,63}$/),
      intendedAccount: ProviderAccountIdentifier.optional()
    })
  ),
  'bots.composio.connect': ComposioHostedApp,
  'bots.composio.setup': ComposioHostedApp,
  'bots.composio.startSetup': lazyZodSchema(() =>
    z.strictObject({
      ownerBrowser: z.literal(true),
      botId: z.uuid(),
      from: z.enum(COMPOSIO_SETUP_STARTED_FROM),
      app: z.strictObject({ slug: slug(), name: z.string().trim().min(1).max(100) }),
      intendedAccount: ProviderAccountIdentifier.optional()
    })
  )
} as const

export type WillyHostedSetupMethod = keyof typeof methods

function hostedScope<M extends WillyHostedSetupMethod, S extends z.ZodType>(
  action: M,
  args: () => S
) {
  return lazyZodSchema(() => z.strictObject({ action: z.literal(action), args: args() }))
}

export const WillyHostedSetupScopes = [
  hostedScope('bots.connect.start', () =>
    methods['bots.connect.start'].safeExtend({ intendedAccount: ProviderAccountIdentifier })
  ),
  hostedScope('bots.slack.setUpApp', () =>
    methods['bots.slack.setUpApp'].safeExtend({ intendedAccount: ProviderAccountIdentifier })
  ),
  hostedScope('bots.composio.connect', () =>
    ComposioHostedApp.safeExtend({ intendedAccount: ProviderAccountIdentifier })
  ),
  hostedScope('bots.composio.setup', () =>
    ComposioHostedApp.safeExtend({ intendedAccount: ProviderAccountIdentifier })
  ),
  hostedScope('bots.composio.startSetup', () =>
    methods['bots.composio.startSetup'].safeExtend({ intendedAccount: ProviderAccountIdentifier })
  )
] as const

export function isWillyHostedSetupMethod(method: string): method is WillyHostedSetupMethod {
  return Object.hasOwn(methods, method)
}

export function willyHostedSetupArgs<M extends WillyHostedSetupMethod>(method: M, params: unknown) {
  return params && typeof params === 'object' && !Array.isArray(params)
    ? methods[method].safeParse(
        Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined))
      ).data
    : undefined
}
