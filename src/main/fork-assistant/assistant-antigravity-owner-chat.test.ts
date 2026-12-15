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
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { readHostedRunningTurn } from '../fork-bots/fork-chat-running-turn'
import { assistantProviderInput } from './assistant-owner-input'
import { SessionMcpTools } from '../mcp-servers/session-mcp-tools'
import { assistantChatTainted } from './assistant-always-allow'
import {
  OUTSIDE,
  WILLY,
  WILLY_ID,
  assistantAskIpc,
  call,
  foreman,
  profile,
  runtime,
  sendMessage,
  store,
  tokens,
  willy
} from './assistant-owner-chat-rpc.test-fixture'
import { waitingAsks } from './assistant-ask-store'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { markAssistant } from './assistant-mark'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { readWillyAudit } from './willy-owner-authority'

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

async function openAntigravityHome(verifyLocalOwner = false) {
  const bot = verifyLocalOwner ? { ...antigravityWilly, id: WILLY_BOT_ID } : antigravityWilly
  const bots = [bot, foreman]
  vi.mocked(runtime.bots.list).mockReturnValue(bots)
  vi.mocked(profile.getBots).mockReturnValue(bots)
  if (verifyLocalOwner) {
    markAssistant(store, bot.id)
    installForkSessionBots({ bots: () => bots, db: () => runtime.getExistingOrchestrationDb() })
    forkCallerTokens.revokeSession(WILLY)
    tokens.set(WILLY, forkCallerTokens.mint({ botId: bot.id, sessionId: WILLY, agent: false }))
  }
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
      agent.on('session/new', (request) =>
        agent.reply(request, { sessionId: THREAD, configOptions: [MODE] })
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
    sessionId: WILLY,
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
  const send = async (caller: RpcCallerIdentity = DESKTOP_RPC_CALLER, queued = false) => {
    const input = sendMessage(
      WILLY,
      queued,
      rig.store.requireWritableRecord(WILLY).lease.runtimeFence,
      hostTestOperationId()
    )
    const response = await call(
      'agentSession.send',
      input,
      undefined,
      caller,
      undefined,
      undefined,
      verifyLocalOwner && caller === DESKTOP_RPC_CALLER ? 'window' : undefined
    )
    expect(response, JSON.stringify(response)).toMatchObject({ ok: true, result: { ok: true } })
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
  return {
    rig,
    children,
    send,
    opened,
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

it('attributes a verified local owner action to Willy on an actual Antigravity prompt', async () => {
  const chat = await openAntigravityHome(true)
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
