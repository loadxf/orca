import * as z from 'zod'
import { lazyZodSchema } from '../../../../src/shared/schema/lazy-zod-schema'
import { getUsageWindowSections } from '../../../../src/shared/agent-usage/display/usage-provider-windows'
import type { ProviderRateLimits } from '../accounts-snapshot'

const CurrencyBalanceSchema = lazyZodSchema(() =>
  z.object({
    unit: z.literal('currency'),
    balance: z.number(),
    currencyCode: z.string().min(1)
  })
)

export type UsageBalance = { amount: number; currencyCode: string }

/** A prepaid provider's balance (DeepSeek), which it reports instead of any usage window. */
export function readBalanceOnlyUsage(limits: ProviderRateLimits | null): UsageBalance | null {
  if (!limits || getUsageWindowSections(limits).length > 0) {
    return null
  }
  // The decoded snapshot passes extraUsage through untyped.
  const parsed = CurrencyBalanceSchema.safeParse(limits.extraUsage)
  return parsed.success
    ? { amount: parsed.data.balance, currencyCode: parsed.data.currencyCode }
    : null
}
