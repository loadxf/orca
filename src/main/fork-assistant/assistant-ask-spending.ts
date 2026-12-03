// Plan 5.5 and 17 (A29): spending. A purchase can't be stored and done later (the page moves on), and
// Orca has no tab pause, so the assistant's own actions in Orca's browser are what asks: a click,
// typing or a choice on a page Orca recognises as a payment page is held. Approval runs that action
// if the tab is still on that page; or the owner finishes it there by hand.
import { clipForOwner } from '../../shared/fork-assistant/assistant-asks'
import type { AskFirstRule, HoldContext } from './assistant-ask-hold'
import type { AskCall } from './assistant-owner-call'
import { isSameBrowserUrl } from '../../shared/browser/client-hosting/browser-expected-url'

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
  'browser.pagePromptAnswer',
  'browser.find',
  'browser.wait'
] as const

// Answers to a prompt or file picker name only the request, not its tab, so the page can't be read.
const UNPLACED = new Set(['browser.fileChooserAnswer', 'browser.pagePromptAnswer'])
// `browser.find` actions that only look; every other one clicks, types or checks.
const FIND_READS = new Set(['text', 'count', 'hover', 'focus', 'highlight', 'scrollintoview'])

function field(params: unknown, key: string): unknown {
  return typeof params === 'object' && params !== null
    ? Object.getOwnPropertyDescriptor(params, key)?.value
    : undefined
}

/** Whether the call acts on the page: a wait only when it runs page script, a find unless it looks. */
function acts(method: string, params: unknown): boolean {
  if (method === 'browser.wait') {
    return typeof field(params, 'fn') === 'string'
  }
  if (method === 'browser.find') {
    return !FIND_READS.has(String(field(params, 'action')).toLowerCase())
  }
  return true
}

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
  const worktree = field(params, 'worktree')
  const page = field(params, 'page')
  return {
    ...(typeof worktree === 'string' ? { worktree } : {}),
    ...(typeof page === 'string' ? { page } : {})
  }
}

function pageOf(result: unknown): PaymentPage | null {
  // The page's value comes back serialized; the expression's own value is a JSON string too.
  const once: unknown = typeof result === 'string' ? JSON.parse(result) : null
  const page: unknown = typeof once === 'string' ? JSON.parse(once) : once
  return typeof page === 'object' && page !== null && 'url' in page && typeof page.url === 'string'
    ? {
        url: page.url,
        card: 'card' in page && page.card === true,
        frame: 'frame' in page && page.frame === true
      }
    : null
}

async function readPage(
  method: string,
  params: unknown,
  context: HoldContext
): Promise<PaymentPage | null> {
  if (!context.runtime || UNPLACED.has(method)) {
    return null
  }
  try {
    const { result } = await context.runtime.browserEval({
      ...target(params),
      expression: PAGE_CHECK
    })
    return pageOf(result)
  } catch {
    return null
  }
}

/** At approval, the tab the call acts on, read as the owner. */
async function pageNow(params: unknown, call: AskCall): Promise<PaymentPage | null> {
  const read = await call('browser.eval', { ...target(params), expression: PAGE_CHECK })
  try {
    return read.ok ? pageOf(field(read.result, 'result')) : null
  } catch {
    return null
  }
}

function spendingRule(method: string): AskFirstRule {
  return {
    // A page Orca cannot read is held too: it may be a payment page.
    applies: async (params, context) => {
      if (!acts(method, params)) {
        return false
      }
      const page = await readPage(method, params, context)
      return page === null || isPaymentPage(page)
    },
    // The command's own check where it takes one; the recheck below for every command.
    prepare: async (params, context) => {
      const url = (await readPage(method, params, context))?.url
      return url && typeof params === 'object' && params !== null
        ? { ...params, expectUrl: url }
        : params
    },
    snapshot: async (params) => {
      const url = field(params, 'expectUrl')
      return typeof url === 'string' ? url : null
    },
    // Approval acts only while the tab is still on the page the owner saw.
    recheck: async (ask, call) => {
      if (typeof ask.snapshot !== 'string') {
        return null
      }
      const page = await pageNow(ask.params, call)
      if (!page) {
        return 'Orca could not read the page to check it is still the one you saw.'
      }
      return isSameBrowserUrl(page.url, ask.snapshot)
        ? null
        : `the tab moved from ${ask.snapshot} to ${page.url} since you saw it.`
    },
    summary: (params, url) =>
      `${url ? `Act on a payment page (${String(url)})` : 'Act on a page Orca could not check for payment'}: ${clipForOwner(JSON.stringify(params), 200)}`
  }
}

export const SPENDING_ASK_RULES: Readonly<Record<string, AskFirstRule>> = Object.fromEntries(
  BROWSER_ACTIONS.map((method) => [method, spendingRule(method)])
)
