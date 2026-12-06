import * as z from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import type { ProviderRateLimits } from '../../../../shared/agent-usage/rate-limits/rate-limit-types'

// DeepSeek sends money as decimal strings (e.g. "5.8655477480000000", "0E-16").
const DecimalString = lazyZodSchema(() =>
  z.string().regex(/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i)
)
const Currency = lazyZodSchema(() => z.enum(['USD', 'CNY']))

const PlatformWallet = lazyZodSchema(() => z.object({ currency: Currency, balance: DecimalString }))
// Platform account (DSH sign-in): GET /api/v0/users/get_user_summary.
const PlatformSummaryReply = lazyZodSchema(() =>
  z.object({
    code: z.literal(0),
    data: z.object({
      biz_code: z.literal(0),
      biz_data: z.object({
        normal_wallets: z.array(PlatformWallet),
        bonus_wallets: z.array(PlatformWallet)
      })
    })
  })
)

// Official API key: GET https://api.deepseek.com/user/balance.
const ApiBalanceReply = lazyZodSchema(() =>
  z.object({
    balance_infos: z.array(z.object({ currency: Currency, total_balance: DecimalString }))
  })
)

export type DshBalance = { amount: number; currencyCode: string }

type WalletTotal = { currency: z.infer<typeof Currency>; amount: number }

// Totals are per currency; the wallet with the most money is the one the account spends from.
function largestTotal(totals: readonly WalletTotal[]): DshBalance | null {
  const byCurrency = new Map<string, number>()
  for (const { currency, amount } of totals) {
    if (Number.isFinite(amount)) {
      byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + amount)
    }
  }
  let best: DshBalance | null = null
  for (const [currencyCode, amount] of byCurrency) {
    if (best === null || amount > best.amount) {
      best = { amount, currencyCode }
    }
  }
  return best
}

/** Recharge plus bonus balance from a Platform account summary; null when the reply is not one. */
export function parseDshPlatformBalance(payload: unknown): DshBalance | null {
  const parsed = PlatformSummaryReply.safeParse(payload)
  if (!parsed.success) {
    return null
  }
  const { normal_wallets: normal, bonus_wallets: bonus } = parsed.data.data.biz_data
  return largestTotal(
    [...normal, ...bonus].map((wallet) => ({
      currency: wallet.currency,
      amount: Number(wallet.balance)
    }))
  )
}

/** Total balance from the official API key balance endpoint; null when the reply is not one. */
export function parseDshApiKeyBalance(payload: unknown): DshBalance | null {
  const parsed = ApiBalanceReply.safeParse(payload)
  if (!parsed.success) {
    return null
  }
  return largestTotal(
    parsed.data.balance_infos.map((info) => ({
      currency: info.currency,
      amount: Number(info.total_balance)
    }))
  )
}

/** DeepSeek has no quota windows, so its usage is the prepaid balance. */
export function dshBalanceRateLimits(
  balance: DshBalance,
  credentialSource: 'dsh-account' | 'api-key',
  now: number
): ProviderRateLimits {
  return {
    provider: 'dsh',
    session: null,
    weekly: null,
    extraUsage: {
      unit: 'currency',
      enabled: true,
      disabledReason: null,
      resetsAt: null,
      balance: balance.amount,
      currencyCode: balance.currencyCode,
      spent: null,
      spendLimit: null,
      spentPercent: null
    },
    updatedAt: now,
    error: null,
    status: 'ok',
    usageMetadata: { source: 'web', attemptedSources: ['web'], credentialSource }
  }
}
