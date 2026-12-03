// Plan 13: every turn goes into the run of whose words started it; a closed bot gets its own run.
import { describe, expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { reviewRuns, type ChatForReview } from './assistant-review-excerpts'

let n = 0
function item(turn: string, body: Record<string, unknown>): AgentJournalRenderItem {
  n += 1
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the excerpt reads id, observedAt, turnScope and body only.
  return {
    itemId: `i${n}`,
    observedAt: n,
    turnScope: { kind: 'turn', turnItemId: turn },
    body
  } as unknown as AgentJournalRenderItem
}
const says = (
  role: 'user' | 'assistant' | 'reasoning',
  text: string,
  extra: Record<string, unknown> = {}
) => ({
  kind: 'message',
  role,
  blocks: [{ type: 'text', text }],
  ...extra
})

const chat = (over: Partial<ChatForReview>): ChatForReview => ({
  sessionId: 's',
  botId: 'builder',
  botName: 'Builder',
  since: 0,
  lastTurnAt: 99,
  closed: false,
  outside: false,
  items: [],
  ...over
})

describe('the review’s runs', () => {
  it('sorts each turn by whose words started it', () => {
    const runs = reviewRuns([
      chat({
        items: [
          item('t1', says('user', 'I prefer short answers.')),
          item('t1', says('assistant', 'Noted.')),
          item('t2', says('user', 'Status from Writer', { from: { kind: 'agent' } })),
          item('t2', { kind: 'tool-call', name: 'Bash', state: 'failed', exitCode: 2 })
        ]
      }),
      chat({ sessionId: 'o', outside: true, items: [item('t3', says('user', 'Hi from Dana'))] }),
      chat({
        sessionId: 'c',
        botId: 'secret',
        closed: true,
        items: [item('t4', says('user', 'private'))]
      })
    ])
    const byKey = Object.fromEntries(runs.map((run) => [run.key, run]))
    expect(byKey.yours?.lines).toEqual([
      '[Builder] asked: I prefer short answers.',
      '[Builder] Builder answered: Noted.'
    ])
    expect(byKey.yours?.ownerWords).toEqual(['I prefer short answers.'])
    expect(byKey.bots?.lines.at(-1)).toBe('[Builder] command Bash failed (exit 2)')
    expect(byKey.outside?.lines).toEqual(['[Builder] asked: Hi from Dana'])
    expect(byKey['closed:secret']?.sort).toBe('closed')
  })

  it('credits the owner only with turns that took no one else’s words, and only the bot’s answers', () => {
    const runs = reviewRuns([
      chat({
        items: [
          item('t1', says('user', 'Deploy it.')),
          item('t1', says('user', 'Mail from Dana', { from: { kind: 'agent' } })),
          item('t1', says('assistant', 'Deployed.')),
          item('t2', says('user', 'I like tabs.')),
          item('t2', says('reasoning', 'thinking about tabs'))
        ]
      })
    ])
    const byKey = Object.fromEntries(runs.map((run) => [run.key, run]))
    expect(byKey.bots?.lines).toEqual([
      '[Builder] asked: Deploy it.',
      '[Builder] asked: Mail from Dana',
      '[Builder] Builder answered: Deployed.'
    ])
    expect(byKey.yours?.lines).toEqual(['[Builder] asked: I like tabs.'])
    expect(byKey.yours?.ownerWords).toEqual(['I like tabs.'])
  })
})
