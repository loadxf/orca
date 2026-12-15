import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { expect, vi } from 'vitest'
import { FORK_CALLER_TOKEN_ENV } from '../../shared/fork-bots/fork-caller-token-env'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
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
import { structuredMailMessage } from '../runtime/orchestration/mailbox/structured-mail/structured-mail-source'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { SessionMcpTools } from '../mcp-servers/session-mcp-tools'
import { outsideOwnerLaunch } from './assistant-outside-owner-launch'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { assistantBotId, markAssistant } from './assistant-mark'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import {
  FOREMAN,
  FOREMAN_ID,
  OUTSIDE,
  WILLY,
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

export const THREAD = 'existing-agy-thread'
export const PROMPT = 'session/prompt'
export const PHONE = { kind: 'paired-device', deviceId: 'owners-phone' } as const
export const antigravityWilly = botOnSetup(willy, { agent: 'antigravity' })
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

export async function openAntigravityHome(sessionId = WILLY, verifyLocalOwner = false) {
  const bot = verifyLocalOwner ? { ...antigravityWilly, id: WILLY_BOT_ID } : antigravityWilly
  const bots = [bot, foreman]
  vi.mocked(runtime.bots.list).mockReturnValue(bots)
  vi.mocked(profile.getBots).mockReturnValue(bots)
  if (verifyLocalOwner) {
    markAssistant(store, bot.id)
    installForkSessionBots({ bots: () => bots, db: () => runtime.getExistingOrchestrationDb() })
    forkCallerTokens.revokeSession(sessionId)
    tokens.set(sessionId, forkCallerTokens.mint({ botId: bot.id, sessionId, agent: false }))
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
      resolveInstructions: async (record) => outsideOwnerLaunch(record)?.replyContext ?? null,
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
          agentCapabilities: {
            sessionCapabilities: { resume: {} },
            _meta: { antigravity: { systemPrompt: { append: true } } }
          }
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
    claimOwner = false,
    text?: string
  ) => {
    const input = sendMessage(
      sessionId,
      queued,
      rig.store.requireWritableRecord(sessionId).lease.runtimeFence,
      hostTestOperationId(),
      text
    )
    const response = await call(
      'agentSession.send',
      claimOwner ? { ...input, body: { ...input.body, typedBy: { by: 'host' } } } : input,
      undefined,
      caller,
      undefined,
      undefined,
      verifyLocalOwner && caller === DESKTOP_RPC_CALLER ? 'window' : undefined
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
      rig.host.stopDelivery()
      await rig.crashRestartHostFromDisk()
      setStructuredAgentSessionHost(rig.host)
      forkCallerTokens.revokeSession(sessionId)
      forkCallerTokens.mint({ botId: bot.id, sessionId, agent: false })
    },
    close: async () => {
      await rig.dispose()
      await router.closeAll()
      children.forEach((child) => child.agent.close())
    }
  }
}

export async function deliverOutsideQuestion(
  chat: Awaited<ReturnType<typeof openAntigravityHome>>,
  subject: string,
  body: string
) {
  const botId = assistantBotId()
  if (!botId) {
    throw new Error('The fixture assistant was not installed')
  }
  const to = `orca_session_id:${OUTSIDE}`
  const run = db.createRun({
    objective: 'Synthetic workspace review',
    coordinatorHandle: `orca_session_id:${FOREMAN}`,
    coordinatorPaneKey: 'foreman-fixture-pane'
  })
  const from = `run:${run.id}`
  const question = db.admitBotRequest({
    rootKey: subject,
    fromBotId: FOREMAN_ID,
    toBotId: botId,
    purpose: 'question',
    depth: 0,
    record: JSON.stringify({
      fromBotId: FOREMAN_ID,
      fromBotName: foreman.name,
      toBotId: botId,
      toBotName: willy.name,
      purpose: 'question',
      depth: 0,
      askers: [{ kind: 'owner' }],
      request: body,
      conversation: null
    } satisfies BotRequestRecord),
    message: { from, to, type: 'question', subject, body }
  })
  if (question.kind !== 'sent') {
    throw new Error('The fixture question was not stored')
  }
  const delivery = structuredMailMessage({
    db,
    mailboxHandle: to,
    dispatchId: null,
    message: question.message,
    cliCommand: 'orca',
    senderSnapshot: () => ({ name: foreman.name, agent: null }),
    followUp: undefined
  })
  const text = delivery.body.blocks[0]
  if (text?.type !== 'text') {
    throw new Error('The fixture delivery did not have a text body')
  }
  expect(text.text).toContain(`orchestration reply --id ${question.message.id} --body`)
  const opened = chat.rig.send(text.text, undefined, {
    internal: true,
    from: delivery.body.from,
    fence: chat.rig.store.requireWritableRecord(OUTSIDE).lease.runtimeFence
  })
  await expect(opened.result).resolves.toMatchObject({ ok: true })
  return { message: question.message, operation: opened.id }
}

export function freshAcpContext(child: FakeAcpChild): string {
  expect(child.agent.frames.map((frame) => frame.method)).not.toContain('session/resume')
  return JSON.stringify(child.agent.frames.find((frame) => frame.method === 'session/new')?.params)
}

export function outsideTurnSettled(
  chat: Awaited<ReturnType<typeof openAntigravityHome>>
): Promise<void> {
  return eventually(async () =>
    expect((await chat.rig.host.currentWork(OUTSIDE))?.working()).toBe(false)
  )
}
