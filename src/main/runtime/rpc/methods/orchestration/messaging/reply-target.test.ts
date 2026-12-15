import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../../../../../shared/orchestration/orchestration-runtime-capabilities'
import { OrcaRuntimeService } from '../../../../orca-runtime'
import { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import { RpcDispatcher } from '../../../dispatcher'
import { ORCHESTRATION_METHODS } from '../orchestration'
import { approvedOutsideMail } from '../../../../../fork-assistant/assistant-draft-mail'
import { formatOrcaSessionAddress } from '../../../../../../shared/agent-session/identity/orca-session-address'
import { testOrcaSessionId } from '../../../../../../shared/agent-session/identity/orca-session-address-test-fixture'
import { setStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { botChat } from '../federation/sending-bot-turn.test-fixture'
import { ORCHESTRATION_REPLY_METHOD } from './reply-method'

const PANES: Record<string, string> = {
  term_lead: 'tab_a:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  term_helper: 'tab_b:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
}

describe('a reply names the message it answers', () => {
  let db: OrchestrationDb
  let dispatcher: RpcDispatcher
  let runtime: OrcaRuntimeService
  let requests = 0

  beforeEach(() => {
    db = new OrchestrationDb(':memory:')
    runtime = new OrcaRuntimeService(null)
    vi.spyOn(runtime, 'getTerminalHandleForPaneKey').mockReturnValue(null)
    vi.spyOn(runtime, 'getLiveTerminalPaneKey').mockImplementation((h) => PANES[h] ?? null)
    vi.spyOn(runtime, 'getTerminalPaneKey').mockImplementation((h) => PANES[h] ?? null)
    runtime.setOrchestrationDb(db)
    dispatcher = new RpcDispatcher({ runtime, methods: ORCHESTRATION_METHODS })
  })
  afterEach(() => {
    setStructuredAgentSessionHost(null)
    db.close()
  })

  function reply(id: string, body: string) {
    requests += 1
    return dispatcher.dispatch({
      id: `reply_${requests}`,
      authToken: 'local',
      orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
      orchestrationRequestId: `request_${requests}`,
      method: 'orchestration.reply',
      params: { id, body, from: 'term_helper' }
    })
  }

  it("names the ask it answers among several in one thread, though it lands in the Run's mailbox", async () => {
    const run = db.createRun({
      objective: 'Ship it',
      coordinatorHandle: 'term_lead',
      coordinatorPaneKey: PANES.term_lead!
    })
    const ask = (subject: string, threadId?: string) =>
      db.insertMessage({
        from: 'term_lead',
        to: 'term_helper',
        subject,
        type: 'question',
        threadId,
        runId: run.id
      })
    const first = ask('Which branch?')
    const second = ask('Which port?', first.id)

    await expect(reply(second.id, '5173')).resolves.toMatchObject({ ok: true })
    await expect(reply(first.id, 'main')).resolves.toMatchObject({ ok: true })

    const replies = db.getAllMessagesForHandle(`run:${run.id}`)
    expect(replies.map((m) => [m.body, m.thread_id, m.reply_to]).sort()).toEqual([
      ['5173', first.id, second.id],
      ['main', first.id, first.id]
    ])
  })

  it('admits one approved draft per local request and keeps manual follow-ups available', async () => {
    const sessionId = testOrcaSessionId('draft-approval-bot')
    const { bot, record } = botChat('Assistant', sessionId)
    const address = formatOrcaSessionAddress(sessionId)
    vi.spyOn(runtime.bots, 'list').mockReturnValue([bot])
    const host = {
      deps: { store: { getConversation: (id: string) => (id === sessionId ? record : null) } }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the reply seam reads only the recipient conversation record.
    setStructuredAgentSessionHost(host as Parameters<typeof setStructuredAgentSessionHost>[0])
    const replyAsBot = (id: string, body: string) =>
      ORCHESTRATION_REPLY_METHOD.handler(
        { id, body },
        {
          runtime,
          orchestrationCaller: {
            sessionId,
            orcaSessionId: sessionId,
            workspaceId: record.location.workspaceId,
            terminalHandle: null,
            paneKey: null,
            address
          }
        }
      )
    const run = db.createRun({
      objective: 'A local request',
      coordinatorHandle: 'term_lead',
      coordinatorPaneKey: PANES.term_lead!
    })
    const request = (subject: string) => {
      const admitted = db.admitBotRequest({
        rootKey: subject,
        fromBotId: null,
        toBotId: bot.id,
        purpose: 'question',
        depth: 0,
        record: JSON.stringify({ purpose: 'question', toBotName: 'Assistant' }),
        message: {
          from: 'term_lead',
          to: address,
          subject,
          type: 'question',
          runId: run.id
        }
      })
      if (admitted.kind !== 'sent') {
        throw new Error('Expected a new request')
      }
      return admitted.message.id
    }
    const draft = (id: string, body: string) =>
      approvedOutsideMail.run({ id, botId: bot.id, mailbox: address }, () => replyAsBot(id, body))
    const manual = request('Answered before approval')
    await replyAsBot(manual, 'Already answered')
    await expect(draft(manual, 'Stale copy')).rejects.toThrow(
      'A reply to this request was already sent.'
    )
    const pending = request('Awaiting approval')
    const results = await Promise.allSettled([
      draft(pending, 'First draft'),
      draft(pending, 'Second draft')
    ])
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    await replyAsBot(pending, 'An intentional follow-up')
    expect(
      db.getAllMessagesForHandle(`run:${run.id}`).filter(({ reply_to }) => reply_to === pending)
    ).toHaveLength(2)
  })

  it('queues one peer draft on its original inbound conversation and lets manual replies follow', async () => {
    const receive = (id: string) =>
      db.insertPeerMailMessage({
        conversationId: 'peer-inbox',
        peerFingerprint: 'test-pairing',
        remoteParty: null,
        message: { id, from: 'Paired sender', to: 'term_helper', subject: id }
      }).message!
    const send = (id: string, body: string) =>
      ORCHESTRATION_REPLY_METHOD.handler({ id, body, from: 'term_helper' }, { runtime })
    const draft = (id: string, peerConversationId = 'peer-inbox') =>
      approvedOutsideMail.run(
        { id, botId: 'assistant', mailbox: 'term_helper', peerConversationId },
        () => send(id, 'Approved draft')
      )
    const pending = receive('pending-peer-message')
    await expect(draft(pending.id, 'another-conversation')).rejects.toThrow(
      'could not verify the original local request'
    )
    const posted = await Promise.allSettled([draft(pending.id), draft(pending.id)])
    expect(posted.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected'])
    const alreadyAnswered = receive('already-answered-peer-message')
    await send(alreadyAnswered.id, 'Direct reply')
    await expect(draft(alreadyAnswered.id)).rejects.toThrow('already sent')
    await send(pending.id, 'Manual follow-up')
    const replies = db.db
      .prepare(
        "SELECT payload FROM federation_relay_items WHERE dispatch_id = ? AND kind = 'peer_mail' ORDER BY sequence"
      )
      .all('peer-inbox')
    expect(replies.map((row) => JSON.parse(String(row.payload)))).toMatchObject([
      { replyTo: pending.id, body: 'Approved draft' },
      { replyTo: alreadyAnswered.id, body: 'Direct reply' },
      { replyTo: pending.id, body: 'Manual follow-up' }
    ])
  })
})
