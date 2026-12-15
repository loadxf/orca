import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const ProviderCheckStart = lazyZodSchema(() =>
  z.discriminatedUnion('provider', [
    z.strictObject({ provider: z.literal('orca') }),
    z.strictObject({ provider: z.literal('google'), account: z.email().max(320) }),
    z.strictObject({ provider: z.literal('bot-tool'), name: z.string().trim().min(1).max(256) }),
    z.strictObject({ provider: z.literal('mcp-server'), id: z.string().trim().min(1).max(256) })
  ])
)

export type ProviderCheckTarget = z.infer<typeof ProviderCheckStart>

export const ProviderCheckWait = lazyZodSchema(() =>
  z.strictObject({ flowId: z.uuid(), afterRevision: z.number().int().nonnegative().default(0) })
)

export const PROVIDER_CHECK_OUTCOMES = [
  'verified',
  'returned',
  'denied',
  'expired',
  'failed'
] as const
export type ProviderCheckOutcome = (typeof PROVIDER_CHECK_OUTCOMES)[number]

export type ProviderCheckStatus = {
  flowId: string
  revision: number
  provider: ProviderCheckTarget['provider']
  state: 'starting' | 'pending' | ProviderCheckOutcome
}
