import { describe, expect, it } from 'vitest'
import { parseDshApiKeyBalance, parseDshPlatformBalance } from './dsh-balance-response'

describe('DeepSeek balance replies', () => {
  it('sums recharge and bonus wallets per currency and keeps the largest', () => {
    const reply = {
      code: 0,
      data: {
        biz_code: 0,
        biz_data: {
          normal_wallets: [
            { currency: 'USD', balance: '5.8655477480000000', token_estimation: '0' },
            { currency: 'CNY', balance: '0E-16' }
          ],
          bonus_wallets: [{ currency: 'USD', balance: '1.5' }],
          total_costs: [{ currency: 'USD', amount: '37.14' }]
        }
      }
    }
    const balance = parseDshPlatformBalance(reply)
    expect(balance?.currencyCode).toBe('USD')
    expect(balance?.amount).toBeCloseTo(7.3655477, 6)
    // A failed business code is not a zero balance.
    expect(
      parseDshPlatformBalance({ ...reply, data: { ...reply.data, biz_code: 40001 } })
    ).toBeNull()
    expect(parseDshPlatformBalance({ code: 40003, msg: 'invalid authorization' })).toBeNull()

    expect(
      parseDshApiKeyBalance({
        is_available: true,
        balance_infos: [{ currency: 'CNY', total_balance: '110.00', granted_balance: '10.00' }]
      })
    ).toEqual({ amount: 110, currencyCode: 'CNY' })
    expect(
      parseDshApiKeyBalance({ balance_infos: [{ currency: 'CNY', total_balance: 'NaN' }] })
    ).toBeNull()
  })
})
