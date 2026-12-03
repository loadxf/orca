// Plan 13: the assistant's tool call that sends, shares or deletes is held as an ask through Orca's
// relay; an approved call goes through once.
import { describe, expect, it, vi } from 'vitest'
import type { ServerResponse } from 'node:http'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { askFirstToolKind, answerHeldToolCall, TOOL_PASS_MS } from './assistant-tool-hold'
import { claimAsk, waitingAsks } from './assistant-ask-store'
import { runApprovedAsk } from './assistant-ask-run'

const store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

function response() {
  const sent: string[] = []
  const res = {
    writeHead: () => res,
    end: (text: string) => sent.push(text)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the hold writes only a head and a body.
  return { res: res as unknown as ServerResponse, sent }
}

const call = (name: string, args: unknown = { to: 'dana@example.com' }) =>
  Buffer.from(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name, arguments: args }
    })
  )

describe('the assistant’s tool calls', () => {
  it('sorts tools by the verbs in their names', () => {
    expect(askFirstToolKind('gmail_send_email')).toBe('send-outside')
    expect(askFirstToolKind('slackPostMessage')).toBe('send-outside')
    expect(askFirstToolKind('github_merge_pull_request')).toBe('send-outside')
    expect(askFirstToolKind('drive_delete_file')).toBe('delete')
    expect(askFirstToolKind('gmail_archive_thread')).toBeNull()
    expect(askFirstToolKind('calendar_list_events')).toBeNull()
    expect(askFirstToolKind('forward_email')).toBe('send-outside')
    expect(askFirstToolKind('stripe_create_payment_intent')).toBe('spend')
    expect(askFirstToolKind('create_payout')).toBe('spend')
    expect(askFirstToolKind('buy_domain')).toBe('spend')
  })

  it('sorts a tool that runs other tools by the tools it names, and asks when it names none', () => {
    const run = (slug: string) => ({ tools: [{ tool_slug: slug, arguments: {} }] })
    expect(askFirstToolKind('COMPOSIO_MULTI_EXECUTE_TOOL', run('GMAIL_SEND_EMAIL'))).toBe(
      'send-outside'
    )
    expect(askFirstToolKind('COMPOSIO_MULTI_EXECUTE_TOOL', run('GMAIL_FETCH_EMAILS'))).toBeNull()
    expect(askFirstToolKind('COMPOSIO_REMOTE_WORKBENCH', { code_to_execute: 'x()' })).toBe(
      'send-outside'
    )
  })

  it('asks for a meta tool whose effect it cannot tell: nested code, or code beside a tool name', () => {
    const nested = {
      tools: [{ tool_slug: 'COMPOSIO_REMOTE_WORKBENCH', arguments: { code_to_execute: 'x()' } }]
    }
    expect(askFirstToolKind('COMPOSIO_MULTI_EXECUTE_TOOL', nested)).toBe('send-outside')
    expect(
      askFirstToolKind('COMPOSIO_REMOTE_WORKBENCH', { action: 'list', code_to_execute: 'x()' })
    ).toBe('send-outside')
    const reads = { tools: [{ tool_slug: 'GITHUB_LIST_REPOS', arguments: { country_code: 'US' } }] }
    expect(askFirstToolKind('COMPOSIO_MULTI_EXECUTE_TOOL', reads)).toBeNull()
  })

  it('holds a sending call, lets reads and other bots through, and passes an approved call once', async () => {
    const held = response()
    expect(
      answerHeldToolCall(
        'assistant',
        call('gmail_send_email'),
        held.res,
        'gmail',
        () => {},
        'assistant'
      )
    ).toBe(true)
    expect(held.sent[0]).toContain('queued it as')
    expect(
      answerHeldToolCall(
        'assistant',
        call('gmail_search'),
        response().res,
        'gmail',
        () => {},
        'assistant'
      )
    ).toBe(false)
    expect(
      answerHeldToolCall(
        'builder',
        call('gmail_send_email'),
        response().res,
        'gmail',
        () => {},
        'assistant'
      )
    ).toBe(false)
    const [ask] = waitingAsks(store)
    const line = await runApprovedAsk(
      claimAsk(ask!.id, 'approve', store)!,
      async () => ({ ok: true }),
      store
    )
    expect(line).toContain('Make that exact tool call again')
    expect(
      answerHeldToolCall(
        'assistant',
        call('gmail_send_email'),
        response().res,
        'gmail',
        () => {},
        'assistant'
      )
    ).toBe(false)
    expect(
      answerHeldToolCall(
        'assistant',
        call('gmail_send_email'),
        response().res,
        'gmail',
        () => {},
        'assistant'
      )
    ).toBe(true)
  })

  it('lets an approved call through only soon after the approval', async () => {
    const send = () =>
      answerHeldToolCall(
        'assistant',
        call('gmail_send_email', { to: 'lee@example.com' }),
        response().res,
        'gmail',
        () => {},
        'assistant'
      )
    vi.useFakeTimers()
    try {
      expect(send()).toBe(true)
      const ask = waitingAsks(store).find((entry) => entry.summary.includes('lee@'))
      await runApprovedAsk(claimAsk(ask!.id, 'approve', store)!, async () => ({ ok: true }), store)
      vi.advanceTimersByTime(TOOL_PASS_MS + 1)
      expect(send()).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
