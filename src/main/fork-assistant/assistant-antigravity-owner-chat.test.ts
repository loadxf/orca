import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { FORK_CALLER_TOKEN_ENV } from '../../shared/fork-bots/fork-caller-token-env'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { botCreateOfferOf } from '../../shared/bots/bot-proposal'
import { botOnSetup } from '../../shared/bots/bot-agent-setup'
import { AcpScriptedAgent } from '../acp/process/testing/acp-scripted-agent.test-support'
import { FakeAcpChild } from '../acp/process/testing/acp-scripted-connection.test-fixture'
import { acpStructuredAgentDefinition } from '../acp/session/acp-structured-agent-definitions'
import { AcpStructuredSessionAdapter } from '../acp/session/acp-structured-session-adapter'
import { ANTIGRAVITY_LAUNCH_SPEC } from '../antigravity/antigravity-acp-launch-spec'
import { antigravityHostAccountHome } from '../antigravity/antigravity-host-acp'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { hostTestOperationId } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  createQueuedMessageTestRig,
  QUEUED_RIG_CALLER,
  type QueuedMessageTestRig
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import { StructuredAgentRegistry } from '../native-chat/agent-session-wire/providers/structured-agent-registry'
import { StructuredAgentSessionAdapterRouter } from '../native-chat/agent-session-wire/providers/structured-agent-session-adapter-router'
import { testState } from '../persistence/persistence-test-harness'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import { createAcpStructuredLaunchResolver } from '../runtime/agent-session/launch/structured-agent-launch-composition.test-support'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { SessionMcpTools } from '../mcp-servers/session-mcp-tools'
import { assistantChatTainted } from './assistant-always-allow'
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
  profile,
  runtime,
  sendMessage,
  store,
  tokens,
  willy
} from './assistant-owner-chat-rpc.test-fixture'
import type { BotRequestRecord } from '../bots/bot-request-view'
import { waitingAsks } from './assistant-ask-store'

const THREAD = 'existing-agy-thread'
const PROMPT = 'session/prompt'
const PHONE = { kind: 'paired-device', deviceId: 'owners-phone' } as const
const antigravityWilly = botOnSetup(willy, { agent: 'antigravity' })
const MODE = {
  id: 'mode',
  name: 'Mode',
  category: 'mode',
  type: 'select',
  currentValue: 'default',
  options: [
    { value: 'default', name: 'Default' },
    { value: 'accept-edits', name: 'Accept Edits' }
  ]
}

async function openAntigravityHome(sessionId = WILLY) {
  vi.mocked(runtime.bots.list).mockReturnValue([antigravityWilly, foreman])
  vi.mocked(profile.getBots).mockReturnValue([antigravityWilly, foreman])
  const spec = ANTIGRAVITY_LAUNCH_SPEC
  const home = testState.dir
  let rig: QueuedMessageTestRig
  let records: AgentSessionRecordStore
  const children: FakeAcpChild[] = []
  const resolver = () =>
    createAcpStructuredLaunchResolver(spec, {
      store: records,
      dataDirectory: home,
      resolveWorkspacePath: async () => home,
      readOnlySession: () => (sessionId === OUTSIDE ? 'reply-only' : null),
      resolveEnvironment: async () => ({ HOME: home, GEMINI_API_KEY: 'fixture-key' }),
      resolveCommandSettings: () => ({ antigravityChatAuth: { method: 'gemini-api-key' } }),
      resolveCommand: () => join(home, 'agy'),
      probeVersion: async () => ({ version: '1.5.5' }),
      resolveToolServers: async (_record, _cwd, relays) => {
        expect(relays).toBe(false)
        return SessionMcpTools.none
      },
      savedSession: { hasProviderTurn: async () => true }
    })
  const adapter = new AcpStructuredSessionAdapter({
    spec,
    resolveLaunch: (input) => resolver()(input),
    readLaunch: (identity) => resolver()({ identity }),
    dataDirectory: home,
    readProcessStartTime: async () => 1,
    onDispatchSettledLate: (outcome) => rig?.host.settleLateDispatch(outcome),
    onEvent: (event) => rig?.host.handleAdapterEvent(event),
    connect: (launch, options) => {
      const agent = new AcpScriptedAgent()
      agent.on('initialize', (request) =>
        agent.reply(request, {
          protocolVersion: 1,
          authMethods: [{ id: 'gemini-api-key', name: 'API key' }],
          agentCapabilities: { sessionCapabilities: { resume: {} } }
        })
      )
      agent.on('authenticate', (request) => agent.reply(request, {}))
      const threadId = sessionId === OUTSIDE ? `outside-thread-${children.length}` : THREAD
      agent.on('session/new', (request) =>
        agent.reply(request, { sessionId: threadId, configOptions: [MODE] })
      )
      agent.on('session/resume', (request) => agent.reply(request, { configOptions: [MODE] }))
      agent.on('session/set_config_option', (request) =>
        agent.reply(request, { configOptions: [MODE] })
      )
      const child = new FakeAcpChild(launch, options, agent)
      children.push(child)
      return child
    }
  })
  const agents = new StructuredAgentRegistry([
    { definition: acpStructuredAgentDefinition(spec), adapter }
  ])
  const router = new StructuredAgentSessionAdapterRouter(agents, () => adapter.closeAll())
  rig = await createQueuedMessageTestRig({
    sessionId,
    probeOwner: async () => ({ outcome: 'pid-absent' }),
    attach: {
      provider: 'antigravity',
      agent: 'antigravity',
      providerHandle: undefined,
      accountHome: antigravityHostAccountHome(home)
    },
    location: {
      executionHostId: 'local',
      wslDistro: null,
      workspaceKind: 'folder',
      workspaceId: folderWorkspaceKey(willy.folderWorkspaceId)
    },
    hostDeps: (value) => {
      records = value
      return { agents, adapter: router, mintSpawnToken: randomUUID }
    }
  })
  setStructuredAgentSessionHost(rig.host)
  const send = async (
    caller: RpcCallerIdentity = DESKTOP_RPC_CALLER,
    queued = false,
    claimOwner = false
  ) => {
    const input = sendMessage(
      sessionId,
      queued,
      rig.store.requireWritableRecord(sessionId).lease.runtimeFence,
      hostTestOperationId()
    )
    const response = await call(
      'agentSession.send',
      claimOwner ? { ...input, body: { ...input.body, typedBy: { by: 'host' } } } : input,
      undefined,
      caller
    )
    expect(response, JSON.stringify(response)).toMatchObject(
      claimOwner
        ? { ok: false, error: { code: 'invalid_argument' } }
        : { ok: true, result: { ok: true } }
    )
    return input.envelope.clientOperationId
  }
  const opened = async (index: number, operation: string) => {
    await eventually(async () =>
      expect((await rig.submission(operation))?.dispatchState).toBe('accepted')
    )
    const child = children[index]!
    const prompt = child.agent.frames.findLast((frame) => frame.method === PROMPT)!
    const token = child.launch.env?.[FORK_CALLER_TOKEN_ENV]
    if (!token || !prompt) {
      throw new Error('The ACP child has no prompt or caller credential')
    }
    return { child, token, finish: () => child.agent.reply(prompt, { stopReason: 'end_turn' }) }
  }
  const openedDraft = async (index: number, draft: string) => {
    await eventually(async () => expect((await rig.handoff(draft))?.dispatchState).toBe('accepted'))
    const submission = await rig.handoff(draft)
    if (!submission) {
      throw new Error('The accepted draft lost its submission')
    }
    return opened(index, submission.clientMessageId)
  }
  return {
    rig,
    children,
    send,
    opened,
    openedDraft,
    restart: async () => {
      await rig.crashRestartHostFromDisk()
      setStructuredAgentSessionHost(rig.host)
      forkCallerTokens.revokeSession(WILLY)
      forkCallerTokens.mint({ botId: WILLY_ID, sessionId: WILLY, agent: false })
    },
    close: async () => {
      await rig.dispose()
      await router.closeAll()
      children.forEach((child) => child.agent.close())
    }
  }
}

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
      const ownerId = await chat.send(DESKTOP_RPC_CALLER, true)
      expect(chat.children).toHaveLength(1)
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
      expect((await chat.rig.handoff(ownerId))?.dispatchState).toBe('accepted')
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

it('resumes the actual Antigravity adapter for queued owner turns and revokes the prior tool credential', async () => {
  const chat = await openAntigravityHome()
  try {
    const firstOwnerChild = chat.children.length
    const add = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
      id: 'agi-project',
      kind: 'folder',
      path: testState.dir,
      addedAt: 1,
      displayName: 'Project',
      badgeColor: ''
    })
    const repo = (token: string) =>
      call('repo.add', { path: testState.dir, kind: 'folder' }, WILLY, undefined, WILLY, token)
    const firstId = await chat.send()
    const first = await chat.opened(firstOwnerChild, firstId)
    await expect(repo(first.token)).resolves.toMatchObject({
      ok: true,
      result: { repo: { id: 'agi-project' } }
    })
    const draft = await chat.send(PHONE, true)
    expect(await chat.rig.drafts()).toContainEqual({ messageId: draft, state: 'waiting' })
    expect(chat.children).toHaveLength(firstOwnerChild + 1)
    const queuedAt = performance.now()
    first.finish()
    await eventually(async () =>
      expect((await chat.rig.handoff(draft))?.dispatchState).toBe('accepted')
    )
    const second = await chat.opened(firstOwnerChild + 1, await chat.rig.handoffId(draft))
    const replacementMs = performance.now() - queuedAt
    expect(first.child.exited).toBe(true)
    expect(
      second.child.agent.frames.find((frame) => frame.method === 'session/resume')?.params
    ).toMatchObject({ sessionId: THREAD })
    await expect(repo(first.token)).resolves.toMatchObject({
      ok: false,
      error: { message: /fork_caller_token_required/ }
    })
    await expect(repo(second.token)).resolves.toMatchObject({ ok: true })
    expect(add).toHaveBeenCalledTimes(2)
    tokens.set(WILLY, second.token)
    await expect(
      call(
        'bots.createOffer',
        { callerSessionId: WILLY, name: 'Agy reviewer', purpose: 'Review project work' },
        WILLY
      )
    ).resolves.toMatchObject({ ok: true, result: { offered: true } })
    const page = await chat.rig.host.history({ sessionId: WILLY, direction: 'tail' })
    expect(
      page.ok && page.page.items.map(({ body }) => botCreateOfferOf(body)).filter(Boolean)
    ).toMatchObject([{ botId: WILLY_ID, proposal: { name: 'Agy reviewer' } }])
    await expect(
      call('bots.update', { botId: WILLY_ID, updates: { permissionMode: 'ask' } }, WILLY)
    ).resolves.toMatchObject({ ok: true, result: { heldForOwner: { askId: expect.any(String) } } })
    expect(waitingAsks(store)).toHaveLength(1)
    const update = vi.spyOn(runtime.bots, 'update').mockResolvedValue(antigravityWilly)
    const approve = assistantAskIpc()
    const ask = waitingAsks(store)[0]!
    await expect(approve('approveAsk', false, { id: ask.id })).resolves.toMatchObject({ ok: false })
    expect(update).not.toHaveBeenCalled()
    await expect(approve('approveAsk', true, { id: ask.id })).resolves.toEqual({ ok: true })
    expect(update).toHaveBeenCalledExactlyOnceWith(WILLY_ID, { permissionMode: 'ask' })
    await expect(
      call('bots.update', { botId: WILLY_ID, updates: { permissionMode: 'auto' } }, WILLY)
    ).resolves.toMatchObject({ ok: true, result: { heldForOwner: { askId: expect.any(String) } } })
    const declined = waitingAsks(store)[0]!
    expect(approve('declineAsk', true, { id: declined.id })).toEqual({ ok: true })
    await expect(approve('approveAsk', true, { id: declined.id })).resolves.toMatchObject({
      ok: false
    })
    expect(update).toHaveBeenCalledTimes(1)

    vi.spyOn(runtime, 'showManagedTerminalWorkspace').mockRejectedValue(
      new Error('isolated local workspace lookup')
    )
    vi.spyOn(runtime, 'resolveOrchestrationWorkerServer').mockRejectedValue(
      new OrchestrationError('host_unavailable', 'isolated paired workspace lookup')
    )
    await expect(
      call(
        'orchestration.workerStart',
        { spec: 'Review', worktree: 'id:local', agent: 'claude' },
        WILLY,
        undefined,
        WILLY
      )
    ).resolves.toMatchObject({ ok: false, error: { message: /isolated local workspace lookup/ } })
    await expect(
      call(
        'orchestration.workerStart',
        { spec: 'Review', on: 'pair', worktree: 'id:remote', agent: 'claude' },
        WILLY,
        undefined,
        WILLY
      )
    ).resolves.toMatchObject({ ok: false, error: { message: /isolated paired workspace lookup/ } })
    await expect(
      call('repo.add', { path: testState.dir, kind: 'folder' }, OUTSIDE)
    ).resolves.toMatchObject({ ok: false, error: { message: /assistant_outside_chat/ } })

    second.finish()
    await eventually(async () =>
      expect((await chat.rig.host.currentWork(WILLY))?.working()).toBe(false)
    )
    const eventAt = performance.now()
    const outside = chat.rig.send('A connector event', undefined, {
      internal: true,
      from: { kind: 'agent', senders: [], orchestration: null },
      fence: chat.rig.store.requireWritableRecord(WILLY).lease.runtimeFence
    })
    await expect(outside.result).resolves.toMatchObject({ ok: true })
    const event = await chat.opened(firstOwnerChild + 1, outside.id)
    const reuseMs = performance.now() - eventAt
    expect(chat.children).toHaveLength(firstOwnerChild + 2)
    await expect(repo(event.token)).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    event.finish()
    await eventually(async () =>
      expect((await chat.rig.host.currentWork(WILLY))?.working()).toBe(false)
    )
    const third = await chat.opened(firstOwnerChild + 2, await chat.send())
    await expect(repo(third.token)).resolves.toMatchObject({ ok: true })
    third.child.agent.notify('session/update', {
      sessionId: THREAD,
      update: {
        sessionUpdate: 'tool_call',
        toolCallId: 'fetch-document',
        title: 'Fetch document',
        kind: 'fetch',
        status: 'in_progress'
      }
    })
    await eventually(() => expect(assistantChatTainted(WILLY, store)).toBe(true))
    await expect(repo(third.token)).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    third.finish()
    console.info('Isolated Antigravity fixture dispatch timing', { replacementMs, reuseMs })
  } finally {
    await chat.close()
  }
})

it('recovers an owner-authenticated Antigravity draft from disk and hands it over once', async () => {
  const chat = await openAntigravityHome()
  try {
    const older = chat.children.length
    const first = await chat.opened(older, await chat.send())
    const draft = await chat.send(PHONE, true)
    const receipt = await chat.rig.store.readCommandReceipt({ kind: 'global' }, draft)
    expect(receipt).toMatchObject({
      verdict: 'readable',
      receipt: {
        result: {
          kind: 'queued-draft',
          messageId: draft,
          ownerInputFingerprint: expect.any(String)
        }
      }
    })
    await chat.restart()
    expect(await chat.rig.drafts()).toEqual([
      expect.objectContaining({ messageId: draft, state: 'waiting' })
    ])
    const command = chat.rig.envelope(
      { messageId: draft },
      'agentSession.queuedMessageSend',
      hostTestOperationId()
    )
    const send = chat.rig.host.queuedMessageSend(QUEUED_RIG_CALLER, {
      envelope: {
        ...command,
        expectedRuntimeFence: chat.rig.store.requireWritableRecord(WILLY).lease.runtimeFence
      },
      messageId: draft
    })
    await expect(send).resolves.toMatchObject({ ok: true })
    await eventually(async () =>
      expect((await chat.rig.handoff(draft))?.dispatchState).toBe('accepted')
    )
    const handed = await chat.rig.handoffId(draft)
    const current = await chat.opened(older + 1, handed)
    expect(first.child.exited).toBe(true)
    const repo = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
      id: 'recovered-project',
      kind: 'folder',
      path: testState.dir,
      addedAt: 1,
      displayName: 'Project',
      badgeColor: ''
    })
    await expect(
      call(
        'repo.add',
        { path: testState.dir, kind: 'folder' },
        WILLY,
        undefined,
        WILLY,
        current.token
      )
    ).resolves.toMatchObject({ ok: true })
    expect(repo).toHaveBeenCalledTimes(1)
    const journal = await chat.rig.host.journalReads(WILLY)
    expect((await journal.input({ kind: 'linked-to', messageId: draft })).submissions).toHaveLength(
      1
    )
    expect(current.child.agent.frames.filter((frame) => frame.method === PROMPT)).toHaveLength(1)
    current.finish()
  } finally {
    await chat.close()
  }
})
