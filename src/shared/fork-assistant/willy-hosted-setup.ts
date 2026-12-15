import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { CONNECTOR_CONNECT_SOURCES } from '../connectors/connector-cloud-contract'
import { COMPOSIO_SETUP_STARTED_FROM } from '../rpc-contract/bots-composio-params'

const slug = () => z.string().regex(/^[a-z0-9][a-z0-9_-]{0,99}$/)
const ComposioHostedApp = lazyZodSchema(() =>
  z.strictObject({ ownerBrowser: z.literal(true), botId: z.uuid(), app: slug() })
)

const methods = {
  'bots.connect.start': lazyZodSchema(() =>
    z
      .strictObject({
        ownerBrowser: z.literal(true),
        source: z.enum(CONNECTOR_CONNECT_SOURCES),
        switchAccount: z.boolean(),
        addAccess: z.strictObject({}).optional()
      })
      .refine((request) => !request.addAccess || request.source === 'github')
  ),
  'bots.slack.setUpApp': lazyZodSchema(() =>
    z.strictObject({
      ownerBrowser: z.literal(true),
      botId: z.uuid(),
      teamId: z.string().regex(/^T[A-Z0-9]{1,63}$/)
    })
  ),
  'bots.composio.connect': ComposioHostedApp,
  'bots.composio.setup': ComposioHostedApp,
  'bots.composio.startSetup': lazyZodSchema(() =>
    z.strictObject({
      ownerBrowser: z.literal(true),
      botId: z.uuid(),
      from: z.enum(COMPOSIO_SETUP_STARTED_FROM),
      app: z.strictObject({ slug: slug(), name: z.string().trim().min(1).max(100) })
    })
  )
} as const

export type WillyHostedSetupMethod = keyof typeof methods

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
