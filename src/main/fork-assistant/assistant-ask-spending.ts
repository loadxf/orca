// Plan 5.5 and 17 (A29): spending. A purchase can't be stored and done later (the page moves on), and
// Orca has no tab pause, so the assistant's own actions in Orca's browser are what asks: a click,
// typing or a choice on a page Orca recognises as a payment page is held. Approval runs that action
// if the tab is still on that page; or the owner finishes it there by hand.
import { clipForOwner } from '../../shared/fork-assistant/assistant-asks'
import type { AskFirstRule, HoldContext } from './assistant-ask-hold'

// Actions that can submit, choose, type or run script on the page; reading it never asks.
export const BROWSER_ACTIONS = [
  'browser.eval',
  'browser.exec',
  'browser.mouseDown',
  'browser.mouseUp',
  'browser.drag',
  'browser.dropFiles',
  'browser.upload',
  'browser.fileChooserAnswer',
  'browser.click',
  'browser.dblclick',
  'browser.mouseClick',
  'browser.fill',
  'browser.type',
  'browser.keypress',
  'browser.keyboardInsertText',
  'browser.select',
  'browser.check',
  'browser.dialogAccept',
  'browser.pagePromptAnswer'
] as const

// Whole parts of the path only, so an article about payments is not a payment page.
const PAYMENT_PATH = /(^|[/_.-])(checkout|payment|pay|billing|purchase|place-?order)([/_.-]|$)/i
const PAYMENT_HOSTS =
  /(^|\.)(checkout\.stripe\.com|paypal\.com|pay\.google\.com|checkout\.shopify\.com)/i

/** Read in the page: its address, and whether it has card fields or a payment provider's frame. */
const PAGE_CHECK = `JSON.stringify({
  url: location.href,
  card: !!document.querySelector('input[autocomplete^="cc-"], input[name*="cardnumber" i], input[name*="card_number" i], input[id*="card-number" i]'),
  frame: !!document.querySelector('iframe[src*="stripe.com"], iframe[src*="paypal.com"], iframe[src*="braintree"], iframe[src*="adyen"], iframe[name*="card" i]')
})`

export type PaymentPage = { url: string; card: boolean; frame: boolean }

export function isPaymentPage(page: PaymentPage): boolean {
  let host = ''
  let path = ''
  try {
    const url = new URL(page.url)
    host = url.host
    path = url.pathname
  } catch {
    return page.card || page.frame
  }
  return page.card || page.frame || PAYMENT_PATH.test(path) || PAYMENT_HOSTS.test(host)
}

function target(params: unknown): { worktree?: string; page?: string } {
  if (typeof params !== 'object' || params === null) {
    return {}
  }
  const worktree = Object.getOwnPropertyDescriptor(params, 'worktree')?.value
  const page = Object.getOwnPropertyDescriptor(params, 'page')?.value
  return {
    ...(typeof worktree === 'string' ? { worktree } : {}),
    ...(typeof page === 'string' ? { page } : {})
  }
}

async function readPage(params: unknown, context: HoldContext): Promise<PaymentPage | null> {
  if (!context.runtime) {
    return null
  }
  try {
    const { result } = await context.runtime.browserEval({
      ...target(params),
      expression: PAGE_CHECK
    })
    // The page's value comes back serialized; the expression's own value is a JSON string too.
    const once: unknown = JSON.parse(result)
    const page: unknown = typeof once === 'string' ? JSON.parse(once) : once
    return typeof page === 'object' &&
      page !== null &&
      'url' in page &&
      typeof page.url === 'string'
      ? {
          url: page.url,
          card: 'card' in page && page.card === true,
          frame: 'frame' in page && page.frame === true
        }
      : null
  } catch {
    return null
  }
}

const spending: AskFirstRule = {
  // A page Orca cannot read is held too: it may be a payment page.
  applies: async (params, context) => {
    const page = await readPage(params, context)
    return page === null || isPaymentPage(page)
  },
  // Approval runs the action only while the tab is still on that page (the command's own check).
  prepare: async (params, context) => {
    const url = (await readPage(params, context))?.url
    return url && typeof params === 'object' && params !== null
      ? { ...params, expectUrl: url }
      : params
  },
  snapshot: async (params) =>
    typeof params === 'object' && params !== null && 'expectUrl' in params
      ? params.expectUrl
      : null,
  summary: (params, url) =>
    `${url ? `Act on a payment page (${String(url)})` : 'Act on a page Orca could not check for payment'}: ${clipForOwner(JSON.stringify(params), 200)}`
}

export const SPENDING_ASK_RULES: Readonly<Record<string, AskFirstRule>> = Object.fromEntries(
  BROWSER_ACTIONS.map((method) => [method, spending])
)
