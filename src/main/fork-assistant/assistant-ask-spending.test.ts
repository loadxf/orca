// Plan 13 and trial 11: a checkout page is recognised, and an ordinary page is not.
import { describe, expect, it } from 'vitest'
import { LOCAL_CLI_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { isPaymentPage, SPENDING_ASK_RULES } from './assistant-ask-spending'

const page = (url: string, card = false, frame = false) => ({ url, card, frame })

describe('payment pages', () => {
  it('are known by their address, card fields or a payment provider frame', () => {
    expect(isPaymentPage(page('https://shop.example.com/checkout/step-2'))).toBe(true)
    expect(isPaymentPage(page('https://checkout.stripe.com/c/pay/cs_live'))).toBe(true)
    expect(isPaymentPage(page('https://example.com/cart', true))).toBe(true)
    expect(isPaymentPage(page('https://example.com/settings', false, true))).toBe(true)
  })

  it('leave ordinary pages alone', () => {
    expect(isPaymentPage(page('https://news.example.com/article/payments-industry'))).toBe(false)
    expect(isPaymentPage(page('https://docs.example.com/search?q=pricing'))).toBe(false)
  })
})

describe('a page Orca cannot read', () => {
  it('holds a page action rather than letting it run unchecked', async () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the page check reads only browserEval.
    const runtime = {
      browserEval: async () => {
        throw new Error('no local browser')
      }
    } as never
    const applies = SPENDING_ASK_RULES['browser.eval'].applies!
    expect(await applies({ expression: '1' }, { caller: LOCAL_CLI_RPC_CALLER, runtime })).toBe(true)
  })
})

describe('an approved page action', () => {
  it('runs only while the tab it acts on is still the page the owner saw', async () => {
    const at = (url: string) => async () => ({
      ok: true as const,
      result: { result: JSON.stringify(JSON.stringify({ url, card: false, frame: false })) }
    })
    const recheck = SPENDING_ASK_RULES['browser.exec'].recheck!
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the recheck reads only params and snapshot.
    const ask = {
      params: { command: 'click @e1' },
      snapshot: 'https://shop.example.com/checkout'
    } as never
    expect(await recheck(ask, at('https://shop.example.com/checkout'))).toBeNull()
    expect(await recheck(ask, at('https://shop.example.com/confirm'))).toContain('moved')
  })
})
