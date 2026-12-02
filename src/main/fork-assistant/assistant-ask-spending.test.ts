// Plan 13 and trial 11: a checkout page is recognised, and an ordinary page is not.
import { describe, expect, it } from 'vitest'
import { isPaymentPage } from './assistant-ask-spending'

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
