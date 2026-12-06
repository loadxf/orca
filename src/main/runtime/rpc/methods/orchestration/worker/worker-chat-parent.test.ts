import { describe, expect, it } from 'vitest'
import { workerChatParent, type WorkerChatParentReads } from './worker-chat-parent'
import { createOrcaSessionId } from '../../../../../../shared/agent-session/identity/orca-session-address'

const LEAD = createOrcaSessionId(() => '11111111-1111-4111-8111-111111111111')
const MIDDLE = createOrcaSessionId(() => '22222222-2222-4222-8222-222222222222')
const LEAF = createOrcaSessionId(() => '33333333-3333-4333-8333-333333333333')

type Row = NonNullable<ReturnType<WorkerChatParentReads['getDispatchContextById']>>
const row = (fields: Partial<Row>): Row => ({
  run_id: 'run-1',
  creator_dispatch_id: null,
  creator_orca_session_id: null,
  creator_handle: null,
  creator_pane_key: null,
  assignee_orca_session_id: null,
  assignee_handle: null,
  ...fields
})

function reads(latest: Row, byId: Record<string, Row>): WorkerChatParentReads {
  return {
    getLatestDispatchForTerminal: () => latest,
    getDispatchContextById: (id) => byId[id],
    getRun: () => undefined
  }
}

describe('workerChatParent', () => {
  it("links a worker's worker to the chat a person can type in, not the worker between", () => {
    const first = row({ creator_orca_session_id: LEAD, assignee_orca_session_id: MIDDLE })
    const second = row({
      creator_dispatch_id: 'd-first',
      creator_orca_session_id: MIDDLE,
      assignee_orca_session_id: LEAF
    })
    const parent = workerChatParent(
      reads(second, { 'd-first': first }),
      { handle: 'sw_leaf', paneKey: 'tab:leaf' },
      () => null
    )
    expect(parent).toEqual({
      address: `orca_session_id:${LEAD}`,
      terminalHandle: null,
      orcaSessionId: LEAD
    })
  })

  it('names a terminal creator by the handle its pane has now', () => {
    const dispatch = row({ creator_handle: 'term_old', creator_pane_key: 'tab-1:leaf-1' })
    const parent = workerChatParent(
      reads(dispatch, {}),
      { handle: 'sw_leaf', paneKey: 'tab:leaf' },
      (pane) => (pane === 'tab-1:leaf-1' ? 'term_new' : null)
    )
    expect(parent).toEqual({ address: 'term_new', terminalHandle: 'term_new', orcaSessionId: null })
  })
})
