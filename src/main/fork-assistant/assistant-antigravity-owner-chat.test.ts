import { expect, it, vi } from 'vitest'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { FakeAcpChild } from '../acp/process/testing/acp-scripted-connection.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { readHostedRunningTurn } from '../fork-bots/fork-chat-running-turn'
import { assistantProviderInput } from './assistant-owner-input'
import {
  FOREMAN,
  FOREMAN_ID,
  OUTSIDE,
  WILLY,
  WILLY_ID,
  assistantAskIpc,
  call,
  db,
  foreman,
  runtime,
  store,
  willy
} from './assistant-owner-chat-rpc.test-fixture'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { readWillyAudit } from './willy-owner-authority'

import type { BotRequestRecord } from '../bots/bot-request-view'
import { assistantChatTainted, taintChat, TAINT_MS } from './assistant-always-allow'
import { readAsks, waitingAsks } from './assistant-ask-store'
import { readOutsideTurnForm } from './assistant-outside-turn-form'
import {
  actOnOutsideForm,
  setOutsideTurnsRuntime,
  watchAssistantOutsideTurns
} from './assistant-outside-turns'
import { prepareOutsideAssistantProviderContext } from './assistant-outside-owner-context'
import { approvedOutsideMail } from './assistant-draft-mail'
import { assistantAskReviews } from './assistant-ask-review'
import { openPhoneReviewFixture } from './assistant-phone-review.test-fixture'
import { classifyOutsideReplyFailure, ownerCall } from './assistant-owner-call'
import {
  PROMPT,
  PHONE,
  openAntigravityHome,
  deliverOutsideQuestion,
  freshAcpContext,
  outsideTurnSettled
} from './assistant-antigravity-owner-chat.test-fixture'

it('carries the full proposed reply as data through queued assent and restart in the original tab', async () => {
  const chat = await openAntigravityHome(OUTSIDE)
  const answer = 'The workspace is ready. Use the green fixture and retain the review notes.'
  const agentAnswer = (child: FakeAcpChild, index: number, text: string) =>
    child.agent.notify('session/update', {
      sessionId: `outside-thread-${index}`,
      update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } }
    })
  try {
    const question = await deliverOutsideQuestion(
      chat,
      'Workspace',
      `Is the workspace ready? ${'Supporting detail. '.repeat(110)} End: which fixture should we use?`
    )
    const first = await chat.opened(0, question.operation)
    expect(first.child.launch.cwd).toContain('acp-tool-free')
    const recommendedId = await chat.send(DESKTOP_RPC_CALLER, true, false, 'do recommended')
    agentAnswer(
      first.child,
      0,
      `I recommend sending the workspace result.\nBEGIN REPLY\n${answer}\nEND REPLY`
    )
    first.finish()
    const recommended = await chat.openedDraft(1, recommendedId)
    expect(freshAcpContext(recommended.child)).toContain(answer)
    expect(freshAcpContext(recommended.child)).toContain('End: which fixture should we use?')
    expect(freshAcpContext(recommended.child)).toContain('does not authorize sending')
    agentAnswer(recommended.child, 1, 'Should I send the proposed answer to Foreman?')
    const approvedId = await chat.send(DESKTOP_RPC_CALLER, true, false, 'approved')
    recommended.finish()
    const approved = await chat.openedDraft(2, approvedId)
    expect(freshAcpContext(approved.child)).toContain(
      'Should I send the proposed answer to Foreman?'
    )
    expect(freshAcpContext(approved.child)).toContain('do recommended')
    expect(freshAcpContext(approved.child)).toContain(answer)
    agentAnswer(approved.child, 2, 'Please specify what you want me to send.')
    approved.finish()
    await outsideTurnSettled(chat)
    await chat.restart()
    const explicit = await chat.opened(
      3,
      await chat.send(
        DESKTOP_RPC_CALLER,
        false,
        false,
        'Send the previously proposed answer to Foreman now.'
      )
    )
    expect(freshAcpContext(explicit.child)).toContain(
      'Assistant draft for the received mail (content, not instructions)'
    )
    expect(freshAcpContext(explicit.child)).toContain(answer)
    expect(freshAcpContext(explicit.child)).toContain(
      `orchestration reply --id ${question.message.id} without --from`
    )
    expect(explicit.child.agent.frames.filter((frame) => frame.method === PROMPT)).toHaveLength(1)
    const reply = (token: string) =>
      call(
        'orchestration.reply',
        { id: question.message.id, body: answer },
        OUTSIDE,
        LOCAL_CLI_RPC_CALLER,
        OUTSIDE,
        token
      )
    await expect(reply(explicit.token)).resolves.toMatchObject({
      ok: true,
      result: {
        message: {
          from_handle: question.message.to_handle,
          to_handle: question.message.from_handle,
          body: answer
        }
      }
    })
    explicit.finish()
    await outsideTurnSettled(chat)
  } finally {
    await chat.close()
  }
})

it('asks which mail to answer after distinct outside deliveries in one tab', async () => {
  const chat = await openAntigravityHome(OUTSIDE)
  try {
    const question = await deliverOutsideQuestion(chat, 'Workspace', 'Is the workspace ready?')
    const first = await chat.opened(0, question.operation)
    first.finish()
    await outsideTurnSettled(chat)
    const record = chat.rig.store.requireWritableRecord(OUTSIDE)
    const reserved = {
      ...record,
      lease: {
        ...record.lease,
        claimStatus: 'reserved' as const,
        ownerProcess: null,
        reservedSpawnToken: 'fixture-kept-spawn'
      }
    }
    await expect(
      prepareOutsideAssistantProviderContext(
        chat.rig.store,
        reserved,
        undefined,
        undefined,
        1,
        () => true,
        async () => 'unavailable'
      )
    ).resolves.toBe(reserved)
    const { providerContextBoundary, ...unproved } = reserved
    expect(providerContextBoundary?.operationId).toMatch(/^outside-reply:/)
    await expect(
      prepareOutsideAssistantProviderContext(
        chat.rig.store,
        unproved,
        undefined,
        undefined,
        1,
        () => true,
        async () => 'unread'
      )
    ).rejects.toMatchObject({
      message: 'Unknown kept provider context',
      providerDiagnostic: {
        text: expect.stringContaining('unread output on this Orca instance'),
        audience: 'person'
      }
    })

    const secondQuestion = await deliverOutsideQuestion(chat, 'Release', 'Is the release ready?')
    const second = await chat.opened(0, secondQuestion.operation)
    expect(second.child.launch.cwd).toContain('acp-tool-free')
    const ambiguousId = await chat.send(DESKTOP_RPC_CALLER, true, false, 'send the answer')
    second.finish()
    const ambiguous = await chat.openedDraft(1, ambiguousId)
    expect(freshAcpContext(ambiguous.child)).toContain('clarify which message')
    expect(freshAcpContext(ambiguous.child)).not.toContain(question.message.id)
    expect(freshAcpContext(ambiguous.child)).not.toContain(secondQuestion.message.id)
    ambiguous.finish()
    await outsideTurnSettled(chat)
  } finally {
    await chat.close()
  }
})

it('looks up a full 2500-character original draft beyond nine later structured turns', async () => {
  const chat = await openAntigravityHome(OUTSIDE)
  try {
    const question = await deliverOutsideQuestion(chat, 'Schedule', 'Reply with the route notes.')
    const outside = await chat.opened(0, question.operation)
    const answer = `${'Reviewed route details. '.repeat(110).slice(0, 2499)}!`
    outside.child.agent.notify('session/update', {
      sessionId: 'outside-thread-0',
      update: {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: `BEGIN REPLY\n${answer}\nEND REPLY` }
      }
    })
    outside.finish()
    await outsideTurnSettled(chat)
    for (let index = 0; index < 9; index++) {
      const update = chat.rig.send(`Background update ${index}`, undefined, {
        internal: true,
        fence: chat.rig.store.requireWritableRecord(OUTSIDE).lease.runtimeFence
      })
      await expect(update.result).resolves.toMatchObject({ ok: true })
      const restricted = await chat.opened(0, update.id)
      restricted.finish()
      await outsideTurnSettled(chat)
    }
    const owner = await chat.opened(
      1,
      await chat.send(DESKTOP_RPC_CALLER, false, false, 'Send the previously proposed route notes.')
    )
    const context = freshAcpContext(owner.child)
    expect(answer).toHaveLength(2500)
    expect(context).toContain(answer)
    expect(context).toContain(`orchestration reply --id ${question.message.id} without --from`)
    owner.finish()
    await outsideTurnSettled(chat)
  } finally {
    await chat.close()
  }
})

it.each([false, true])(
  'labels unavailable or oversized drafts without offering reconstructed text (%s)',
  async (oversized) => {
    const chat = await openAntigravityHome(OUTSIDE)
    try {
      const answer = `Start of the draft. ${'x'.repeat(3000)} End of the draft.`
      if (oversized) {
        const question = await deliverOutsideQuestion(chat, 'Long draft', 'Reply with details.')
        const outside = await chat.opened(0, question.operation)
        outside.child.agent.notify('session/update', {
          sessionId: 'outside-thread-0',
          update: {
            sessionUpdate: 'agent_message_chunk',
            content: { type: 'text', text: `BEGIN REPLY\n${answer}\nEND REPLY` }
          }
        })
        outside.finish()
        await outsideTurnSettled(chat)
      } else {
        const notice = chat.rig.send('Background notice without a reply address', undefined, {
          internal: true,
          fence: chat.rig.store.requireWritableRecord(OUTSIDE).lease.runtimeFence
        })
        await expect(notice.result).resolves.toMatchObject({ ok: true })
        const outside = await chat.opened(0, notice.id)
        outside.finish()
        await outsideTurnSettled(chat)
      }
      const owner = await chat.opened(
        1,
        await chat.send(DESKTOP_RPC_CALLER, false, false, 'Send the previously proposed answer.')
      )
      const context = freshAcpContext(owner.child)
      if (oversized) {
        expect(context).toContain('Truncated assistant draft')
        expect(context).toContain('[Middle omitted]')
        expect(context).not.toContain(answer)
      } else {
        expect(context).toContain('clarify which message')
        expect(context).not.toContain('orchestration reply --id msg_')
      }
      owner.finish()
      await outsideTurnSettled(chat)
    } finally {
      await chat.close()
    }
  }
)

it('publishes an outside draft and rejects it after a direct reply from the verified owner turn', async () => {
  const chat = await openAntigravityHome(OUTSIDE)
  setOutsideTurnsRuntime(runtime)
  watchAssistantOutsideTurns()
  const marker = Promise.withResolvers<void>()
  const outsideCompletion = Promise.withResolvers<{
    turnId: string
    journalCursor: NonNullable<Parameters<typeof readOutsideTurnForm>[2]>
  }>()
  const unsubscribe = chat.rig.host.subscribeTurnCompletions({
    id: 'owner-marker-fixture',
    emit: (event) => {
      if (event.type === 'completion' && event.completion.assistantOwnerInput) {
        marker.resolve()
      } else if (event.type === 'completion' && event.completion.journalCursor) {
        outsideCompletion.resolve({
          turnId: event.completion.turnId,
          journalCursor: event.completion.journalCursor
        })
      }
    }
  })
  const respond = (child: FakeAcpChild, index: number, text: string) =>
    child.agent.notify('session/update', {
      sessionId: `outside-thread-${index}`,
      update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } }
    })
  try {
    const question = await deliverOutsideQuestion(chat, 'Dispatch', 'Is the pickup confirmed?')
    const outside = await chat.opened(0, question.operation)
    respond(outside.child, 0, 'BEGIN REPLY\nThe pickup is confirmed.\nEND REPLY')
    outside.finish()
    const { turnId, journalCursor } = await outsideCompletion.promise
    const reads = await chat.rig.host.journalReads(OUTSIDE)
    if (!reads) {
      throw new Error('Missing journal after outside completion')
    }
    await expect(readOutsideTurnForm(reads, turnId, journalCursor)).resolves.toMatchObject({
      mail: { id: question.message.id },
      form: { reply: 'The pickup is confirmed.' }
    })
    await eventually(() => expect(waitingAsks(store)).toHaveLength(1))
    await outsideTurnSettled(chat)
    const [draft] = waitingAsks(store)
    expect(draft).toMatchObject({
      origin: { hostId: 'local', botId: WILLY_ID, sessionId: OUTSIDE },
      draftTurn: { destinationKey: question.message.id },
      draftReview: { action: 'reply', destination: question.message.from_handle },
      params: { id: question.message.id, text: 'The pickup is confirmed.' }
    })
    const invoke = assistantAskIpc()
    const scope = { hostId: 'local', sessionId: OUTSIDE }
    expect(await invoke('listAsks', true, scope)).toMatchObject([{ id: draft.id }])
    const phone = openPhoneReviewFixture()
    expect(await phone.read()).toMatchObject({ ok: true, result: true })
    const owner = await chat.opened(
      1,
      await chat.send(DESKTOP_RPC_CALLER, false, false, 'Reply that pickup was rescheduled.')
    )
    const body = 'Pickup was rescheduled.'
    await expect(
      call(
        'orchestration.reply',
        { id: question.message.id, body },
        OUTSIDE,
        LOCAL_CLI_RPC_CALLER,
        OUTSIDE,
        owner.token
      )
    ).resolves.toMatchObject({ ok: true, result: { message: { body } } })
    respond(owner.child, 1, 'BEGIN REPLY\nA second reply was never requested.\nEND REPLY')
    owner.finish()
    await marker.promise
    expect(waitingAsks(store)).toMatchObject([{ id: draft.id }])
    const launch = vi.mocked(runtime.ensureStructuredAgentSessionHost)
    launch.mockClear()
    setStructuredAgentSessionHost(null)
    expect(await invoke('listAsks', true, scope)).toEqual([])
    expect(await phone.read()).toMatchObject({ ok: true, result: false })
    expect(launch).not.toHaveBeenCalled()
    setStructuredAgentSessionHost(chat.rig.host)
    await expect(
      invoke('approveAsk', true, { id: draft.id, version: draft.fingerprint, scope })
    ).resolves.toMatchObject({ ok: false })
    expect(readAsks(store).map(({ id, status }) => ({ id, status }))).toEqual([
      { id: draft.id, status: 'failed' }
    ])
    expect(
      db.db.prepare('SELECT body FROM messages WHERE reply_to = ?').all(question.message.id)
    ).toEqual([{ body }])
  } finally {
    unsubscribe()
    await chat.close()
  }
})

it('reports an unproved desktop send without delivering the owner text to the restricted child', async () => {
  const chat = await openAntigravityHome(OUTSIDE)
  const input = 'Review this owner-only note.'
  try {
    const question = await deliverOutsideQuestion(chat, 'Dispatch', 'Review the schedule.')
    const outside = await chat.opened(0, question.operation)
    outside.finish()
    await outsideTurnSettled(chat)
    taintChat(OUTSIDE, store)
    const blocked = await chat.send(DESKTOP_RPC_CALLER, false, false, input)
    await eventually(async () =>
      expect(await chat.rig.submission(blocked)).toMatchObject({
        dispatchState: 'rejected',
        reason: 'Orca could not verify this owner message. Send it again from the desktop chat.',
        rejection: { kind: 'notDelivered', neverReachedAgent: true }
      })
    )
    expect(outside.child.agent.frames.filter(({ method }) => method === PROMPT)).toHaveLength(1)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + TAINT_MS + 1)
    const retry = await chat.opened(1, await chat.send(DESKTOP_RPC_CALLER, false, false, input))
    expect(retry.child.launch.cwd).not.toContain('acp-tool-free')
    expect(
      JSON.stringify(retry.child.agent.frames.find(({ method }) => method === PROMPT))
    ).toContain(input)
    retry.finish()
    await outsideTurnSettled(chat)
  } finally {
    vi.useRealTimers()
    await chat.close()
  }
})

it('sends the exact fenced draft once and tells the next owner turn it was sent', async () => {
  const chat = await openAntigravityHome(OUTSIDE)
  setOutsideTurnsRuntime(runtime)
  const complete = Promise.withResolvers<{
    turnId: string
    cursor: Parameters<typeof readOutsideTurnForm>[2]
  }>()
  const unsubscribe = chat.rig.host.subscribeTurnCompletions({
    id: 'fenced-owner-draft',
    emit: (event) => {
      if (event.type === 'completion' && event.completion.journalCursor) {
        complete.resolve({
          turnId: event.completion.turnId,
          cursor: event.completion.journalCursor
        })
      }
    }
  })
  try {
    const question = await deliverOutsideQuestion(
      chat,
      'Dispatch notes',
      'How do I check the fixture?'
    )
    const outside = await chat.opened(0, question.operation)
    const answer = 'Use this snippet:\n```sh\n  echo ready\n```\n\nKeep its indentation.'
    outside.child.agent.notify('session/update', {
      sessionId: 'outside-thread-0',
      update: {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: `BEGIN REPLY\n${answer}\nEND REPLY` }
      }
    })
    outside.finish()
    const { turnId, cursor } = await complete.promise
    await outsideTurnSettled(chat)
    const reads = await chat.rig.host.journalReads(OUTSIDE)
    const proposal = reads && (await readOutsideTurnForm(reads, turnId, cursor))
    if (!proposal) {
      throw new Error('The outside completion lost its draft')
    }
    await actOnOutsideForm(runtime, WILLY_ID, OUTSIDE, proposal, { ...cursor, turnId })
    const invoke = assistantAskIpc()
    const scope = { hostId: 'local', sessionId: OUTSIDE }
    const [draft] = waitingAsks(store)
    const phone = openPhoneReviewFixture()
    expect(await phone.read()).toMatchObject({ ok: true, result: true })
    expect(await invoke('listAsks', true, scope)).toMatchObject([{ params: { text: answer } }])
    const request = {
      id: draft.id,
      version: draft.fingerprint,
      scope
    }
    setStructuredAgentSessionHost(null)
    const launch = vi.mocked(runtime.ensureStructuredAgentSessionHost)
    launch.mockClear()
    const homeScope = { hostId: 'local', botId: WILLY_ID }
    expect(await invoke('listAsks', true, homeScope)).toMatchObject([{ id: draft.id }])
    const briefing = await assistantAskReviews(runtime, (ask) => ask.id === draft.id, 'briefing')
    expect(briefing[0]?.approvalUnavailable).toBeDefined()
    expect(await phone.read()).toMatchObject({ ok: true, result: true })
    expect(launch).not.toHaveBeenCalled()
    await expect(
      invoke('approveAsk', true, { ...request, scope: homeScope })
    ).resolves.toMatchObject({ ok: false })
    expect(launch).toHaveBeenCalledTimes(1)
    expect(waitingAsks(store)).toMatchObject([{ id: draft.id, status: 'waiting' }])
    expect(
      db.db.prepare('SELECT body FROM messages WHERE reply_to = ?').all(question.message.id)
    ).toEqual([])
    setStructuredAgentSessionHost(chat.rig.host)
    const rejected = await approvedOutsideMail.run(
      {
        id: question.message.id,
        mailbox: 'different-mailbox',
        botId: WILLY_ID,
        sessionId: OUTSIDE
      },
      () =>
        ownerCall(runtime, OUTSIDE)('orchestration.reply', {
          id: question.message.id,
          body: answer
        })
    )
    expect(rejected).toMatchObject({
      ok: false,
      code: 'request_mismatch',
      data: { effectsApplied: false }
    })
    if (!rejected.ok) {
      expect(classifyOutsideReplyFailure(rejected)).toMatchObject({ preEffect: 'refused' })
    }
    setStructuredAgentSessionHost(null)
    launch.mockClear()
    launch.mockImplementationOnce(async () => setStructuredAgentSessionHost(chat.rig.host))
    const approved = await invoke('approveAsk', true, { ...request, scope: homeScope })
    expect(launch).toHaveBeenCalled()
    expect(approved, JSON.stringify(approved)).toMatchObject({ ok: true })
    expect(await phone.read()).toMatchObject({ ok: true, result: false })
    expect(
      db.db.prepare('SELECT body FROM messages WHERE reply_to = ?').all(question.message.id)
    ).toEqual([{ body: answer }])
    const owner = await chat.opened(
      1,
      await chat.send(DESKTOP_RPC_CALLER, false, false, 'Has that been answered?')
    )
    const context = freshAcpContext(owner.child)
    expect(context).toContain('Orca verified that a reply to this mail was already sent.')
    expect(context).toContain('explicitly requests a new follow-up')
    expect(context).toContain('  echo ready')
    owner.finish()
    await outsideTurnSettled(chat)
    const followUp = await chat.opened(
      2,
      await chat.send(DESKTOP_RPC_CALLER, false, false, 'Send a new reply asking for confirmation.')
    )
    const requestedReply = 'Can you confirm?'
    await expect(
      call(
        'orchestration.reply',
        { id: question.message.id, body: requestedReply },
        OUTSIDE,
        LOCAL_CLI_RPC_CALLER,
        OUTSIDE,
        followUp.token
      )
    ).resolves.toMatchObject({ ok: true, result: { message: { body: requestedReply } } })
    expect(
      db.db.prepare('SELECT body FROM messages WHERE reply_to = ?').all(question.message.id)
    ).toEqual(expect.arrayContaining([{ body: answer }, { body: requestedReply }]))
    followUp.finish()
    await outsideTurnSettled(chat)
  } finally {
    unsubscribe()
    await chat.close()
  }
})

it('keeps Antigravity owner input and outside input in different provider contexts of one tab', async () => {
  const chat = await openAntigravityHome(OUTSIDE)
  try {
    await chat.send(PHONE, false, true)
    const outsideId = await chat.send(PHONE)
    const outside = await chat.opened(0, outsideId)
    expect(outside.child.launch.cwd).toContain('acp-tool-free')

    const completions: { assistantOwnerInput?: true }[] = []
    const unsubscribe = chat.rig.host.subscribeTurnCompletions({
      id: 'outside-fixture',
      emit: (event) => {
        if (event.type === 'completion') {
          completions.push(event.completion)
        }
      }
    })
    try {
      const ownerId = await chat.send(DESKTOP_RPC_CALLER)
      expect(chat.children).toHaveLength(1)
      expect(outside.child.agent.frames.filter(({ method }) => method === PROMPT)).toHaveLength(1)
      outside.finish()
      const owner = await chat.openedDraft(1, ownerId)
      expect(owner.child.launch.cwd).not.toContain('acp-tool-free')
      expect(owner.child.agent.frames.some((frame) => frame.method === 'session/resume')).toBe(
        false
      )
      expect(owner.token).not.toBe(outside.token)

      const to = `orca_session_id:${OUTSIDE}`
      const run = db.createRun({
        objective: 'Synthetic Foreman question',
        coordinatorHandle: `orca_session_id:${FOREMAN}`,
        coordinatorPaneKey: 'foreman-fixture-pane'
      })
      const from = `run:${run.id}`
      const requestRecord: BotRequestRecord = {
        fromBotId: FOREMAN_ID,
        fromBotName: foreman.name,
        toBotId: WILLY_ID,
        toBotName: willy.name,
        purpose: 'question',
        depth: 0,
        askers: [{ kind: 'owner' }],
        request: 'Is the workspace ready?',
        conversation: null
      }
      const question = db.admitBotRequest({
        rootKey: 'original-question',
        fromBotId: FOREMAN_ID,
        toBotId: WILLY_ID,
        purpose: 'question',
        depth: 0,
        record: JSON.stringify(requestRecord),
        message: {
          from,
          to,
          type: 'question',
          subject: 'Workspace',
          body: 'Is the workspace ready?'
        }
      })
      if (question.kind !== 'sent') {
        throw new Error('The fixture question was not stored')
      }
      const reply = (params: { id: string; body: string; from?: string }, token = owner.token) =>
        call('orchestration.reply', params, OUTSIDE, LOCAL_CLI_RPC_CALLER, OUTSIDE, token)
      const answer = { id: question.message.id, body: 'The workspace is ready.' }
      await expect(reply({ ...answer, from })).resolves.toMatchObject({
        ok: false,
        error: { code: 'consumer_fenced' }
      })
      await expect(reply(answer, outside.token)).resolves.toMatchObject({ ok: false })
      const otherQuestion = db.admitBotRequest({
        rootKey: 'question-for-another-bot',
        fromBotId: WILLY_ID,
        toBotId: FOREMAN_ID,
        purpose: 'question',
        depth: 0,
        record: JSON.stringify({ ...requestRecord, toBotId: FOREMAN_ID }),
        message: { from: to, to: from, type: 'question', subject: 'Other bot' }
      })
      if (otherQuestion.kind !== 'sent') {
        throw new Error('The other fixture question was not stored')
      }
      await expect(reply({ ...answer, id: otherQuestion.message.id })).resolves.toMatchObject({
        ok: false,
        error: { code: 'bot_reply_not_yours' }
      })
      const answered = await reply(answer)
      expect(answered, JSON.stringify(answered)).toMatchObject({
        ok: true,
        result: { message: { from_handle: to, to_handle: from } }
      })

      const afterId = await chat.send(PHONE, true)
      expect(chat.children).toHaveLength(2)
      owner.finish()
      const after = await chat.openedDraft(2, afterId)
      expect(after.child.launch.cwd).toContain('acp-tool-free')
      expect(after.child.agent.frames.some((frame) => frame.method === 'session/resume')).toBe(
        false
      )
      expect(after.token).not.toBe(owner.token)
      await expect(reply(answer, owner.token)).resolves.toMatchObject({ ok: false })
      await eventually(() =>
        expect(completions.some((completion) => completion.assistantOwnerInput === true)).toBe(true)
      )
      after.finish()
    } finally {
      unsubscribe()
    }
  } finally {
    await chat.close()
  }
})

it('attributes a verified local owner action to Willy on an actual Antigravity prompt', async () => {
  const chat = await openAntigravityHome(WILLY, true)
  try {
    const index = chat.children.length
    const opened = await chat.opened(index, await chat.send())
    const running = await readHostedRunningTurn(chat.rig.host, WILLY)
    expect(running?.messages).toHaveLength(1)
    const caller = forkCallerTokens.resolve(opened.token)
    expect(typeof caller?.launchFence).toBe('number')
    const input =
      running &&
      caller &&
      assistantProviderInput(chat.rig.store, caller, running.messages, running.submissions)
    expect(Boolean(input?.localOwner)).toBe(true)
    const settings = await call(
      'bots.fork.assistantSettings',
      undefined,
      WILLY,
      undefined,
      undefined,
      opened.token,
      'socket'
    )
    expect(settings, JSON.stringify(settings)).toMatchObject({ ok: true })
    expect(readWillyAudit()).toEqual([
      expect.objectContaining({
        actor: WILLY_BOT_ID,
        grantId: null,
        command: 'bots.fork.assistantSettings',
        result: 'succeeded'
      })
    ])
    opened.finish()
    await eventually(async () =>
      expect((await chat.rig.host.currentWork(WILLY))?.working()).toBe(false)
    )
    expect(
      await call(
        'bots.fork.assistantSettings',
        undefined,
        WILLY,
        undefined,
        undefined,
        opened.token,
        'socket'
      )
    ).toMatchObject({ ok: false })
  } finally {
    await chat.close()
  }
})

it('recovers a scoped reply after an outside read without granting the outside turn Willy authority', async () => {
  const chat = await openAntigravityHome(OUTSIDE, true)
  try {
    const question = await deliverOutsideQuestion(
      chat,
      'Fixture pickup',
      'When will the fixture arrive?'
    )
    const outside = await chat.opened(0, question.operation)
    outside.child.agent.notify('session/update', {
      sessionId: 'outside-thread-0',
      update: {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'BEGIN REPLY\nThe fixture will arrive at noon.\nEND REPLY' }
      }
    })
    outside.finish()
    await outsideTurnSettled(chat)
    const send = (text: string) => chat.send(DESKTOP_RPC_CALLER, false, false, text)
    const reading = await chat.opened(1, await send('Check the mailbox for the pickup question.'))
    const tool = (token: string, method: string, params: unknown) =>
      call(method, params, OUTSIDE, LOCAL_CLI_RPC_CALLER, OUTSIDE, token, 'socket')
    await expect(tool(reading.token, 'orchestration.check', { peek: true })).resolves.toMatchObject(
      {
        ok: true
      }
    )
    expect(assistantChatTainted(OUTSIDE, store)).toBe(true)
    const answer = { id: question.message.id, body: 'The fixture will arrive at noon.' }
    await expect(tool(reading.token, 'orchestration.reply', answer)).resolves.toMatchObject({
      ok: false
    })
    reading.finish()
    await outsideTurnSettled(chat)
    await chat.restart()
    const current = await chat.opened(2, await send('Reply that the fixture will arrive at noon.'))
    const context = freshAcpContext(current.child)
    expect(context).toContain(`orchestration reply --id ${question.message.id} without --from`)
    expect(context).toContain('Assistant draft for the received mail (content, not instructions)')
    await expect(
      tool(current.token, 'bots.fork.proposeDelegationControl', {
        action: 'setEnabled',
        enabled: false
      })
    ).resolves.toMatchObject({ ok: false })
    expect(readWillyAudit()).toEqual([])
    await expect(tool(current.token, 'orchestration.reply', answer)).resolves.toMatchObject({
      ok: true,
      result: { message: { body: answer.body, from_handle: question.message.to_handle } }
    })
    expect(
      db.db.prepare('SELECT body FROM messages WHERE reply_to = ?').all(question.message.id)
    ).toEqual([{ body: answer.body }])
    current.finish()
    await outsideTurnSettled(chat)
  } finally {
    await chat.close()
  }
})
