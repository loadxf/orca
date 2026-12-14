import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { FORK_CALLER_TOKEN_ENV } from '../../shared/fork-bots/fork-caller-token-env'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { admitStructuredAgentSessionInput } from '../native-chat/agent-session-wire/delivery/structured-agent-session-input-admission'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { createQueuedMessageTestRig } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { hostTestOperationId } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { testState } from '../persistence/persistence-test-harness'
import { CLAUDE_STRUCTURED_AGENT } from '../claude/structured/claude-structured-agent-definition'
import { composeStructuredLaunch } from '../runtime/agent-session/launch/structured-agent-launch-composition'
import { assistantProviderInput } from './assistant-owner-input'
import { BotCreateOfferSchema } from '../../shared/bots/bot-proposal'
import { BotCreateOfferRequest } from '../../shared/rpc-contract/bots-params'
import { RepoPath } from '../../shared/rpc-contract/projects/repo-params'
import { defineStreamingMethod, type RpcResponse } from '../runtime/rpc/core'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { taintChat } from './assistant-always-allow'
import { claimAsk, queueAsk, waitingAsks } from './assistant-ask-store'
import {
  WILLY,
  WILLY_ID,
  FOREMAN,
  OUTSIDE,
  call,
  cards,
  runtime,
  sendMessage,
  store,
  tokens,
  turn,
  willy
} from './assistant-owner-chat-rpc.test-fixture'

it('publishes one creation card through RPC in an existing Home Chat and keeps creation with the owner', async () => {
  turn.prior = true
  const create = vi.spyOn(runtime.bots, 'createFromOffer').mockResolvedValue({
    existing: true,
    bot: { ...willy, id: 'new-bot', name: 'Local reviewer' }
  })
  await expect(
    call(
      'bots.createOffer',
      {
        callerSessionId: WILLY,
        name: 'Local reviewer',
        purpose: 'Review local changes'
      },
      WILLY
    )
  ).resolves.toMatchObject({ ok: true, result: { offered: true } })
  expect(waitingAsks(store)).toEqual([])
  expect(cards).toHaveLength(1)
  expect(create).not.toHaveBeenCalled()
  const printed: unknown = JSON.parse(cards[0] ?? 'null')
  expect(printed).toMatchObject({
    kind: 'status',
    botCreateOfferWithAgent: {
      botId: WILLY_ID,
      offerId: expect.any(String),
      proposal: { name: 'Local reviewer', purpose: 'Review local changes', agent: 'claude' }
    }
  })
  const offer = BotCreateOfferSchema.parse(JSON.parse(cards[0] ?? 'null').botCreateOfferWithAgent)
  await expect(
    call(
      'bots.create',
      {
        name: offer.proposal.name,
        purpose: offer.proposal.purpose,
        fromOffer: { botId: offer.botId, offerId: offer.offerId }
      },
      undefined,
      DESKTOP_RPC_CALLER
    )
  ).resolves.toMatchObject({ ok: true, result: { bot: { id: 'new-bot' } } })
  expect(create).toHaveBeenCalledTimes(1)
})

it('keeps tainted, outside, unverified and mismatched callers away from the creation card', async () => {
  const proposal = BotCreateOfferRequest.parse({
    callerSessionId: WILLY,
    name: 'Reviewer',
    purpose: 'Review local changes'
  })
  await expect(call('bots.createOffer', proposal)).resolves.toMatchObject({
    ok: false,
    error: { message: /fork_caller_token_required/ }
  })
  await expect(
    call('bots.createOffer', { ...proposal, callerSessionId: OUTSIDE }, OUTSIDE)
  ).resolves.toMatchObject({
    ok: false,
    error: { message: /assistant_outside_chat/ }
  })
  await expect(
    call('bots.createOffer', { ...proposal, callerSessionId: FOREMAN }, WILLY)
  ).resolves.toMatchObject({
    ok: false,
    error: { message: /assistant_acts_as_another/ }
  })
  taintChat(WILLY, store)
  await expect(call('bots.createOffer', proposal, WILLY)).resolves.toMatchObject({
    ok: false,
    error: { message: /outside content/ }
  })
  expect(cards).toEqual([])
  expect(waitingAsks(store)).toEqual([])
})

it('expires a legacy create-offer ask without replaying it or hiding valid approvals', () => {
  const old = queueAsk(
    {
      method: 'bots.createOffer',
      kind: 'ask',
      summary: 'Legacy card',
      params: {},
      chatSessionId: WILLY
    },
    store
  )
  const valid = queueAsk(
    {
      method: 'bots.update',
      kind: 'ask',
      summary: 'Change permissions',
      params: {},
      chatSessionId: WILLY
    },
    store
  )
  expect(claimAsk(old.ask.id, 'approve', store)).toBeNull()
  expect(waitingAsks(store).map((ask) => ask.id)).toEqual([valid.ask.id])
  expect(claimAsk(valid.ask.id, 'decline', store)?.status).toBe('declined')
})

it('refuses an approval-only operation on a streaming route before the handler can run', async () => {
  turn.prior = true
  turn.newProvider = false
  await expect(
    call('agentSession.send', sendMessage(WILLY), undefined, DESKTOP_RPC_CALLER)
  ).resolves.toMatchObject({ ok: true, result: { ok: true } })
  const dispatcher = new RpcDispatcher({
    runtime,
    methods: [
      defineStreamingMethod({
        name: 'repo.add',
        permission: 'workspace',
        params: RepoPath,
        handler: async (_params, _context, emit) => emit({ registered: true })
      })
    ]
  })
  const replies: RpcResponse[] = []
  await dispatcher.dispatchStreamingObjects(
    {
      id: randomUUID(),
      authToken: 'test',
      method: 'repo.add',
      params: { path: 'project', kind: 'folder' },
      forkCallerToken: tokens.get(WILLY)
    },
    (reply) => replies.push(reply)
  )
  expect(replies).toHaveLength(1)
  expect(replies[0]).toMatchObject({
    ok: false,
    error: { message: 'This action needs approval in the Orca window.' }
  })
  expect(waitingAsks(store)).toEqual([])
})

it('uses verified desktop and phone messages in the same Home Chat and rejects the previous bearer', async () => {
  turn.prior = true
  const register = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
    id: 'continuity-project',
    kind: 'folder',
    path: testState.dir,
    displayName: 'Project',
    badgeColor: '',
    addedAt: 1
  })
  const params = { path: testState.dir, kind: 'folder' }
  for (const [caller, queued] of [
    [DESKTOP_RPC_CALLER, false],
    [{ kind: 'paired-device', deviceId: 'owners-phone' } as const, true]
  ] as const) {
    const stale = tokens.get(WILLY)
    await expect(
      call('agentSession.send', sendMessage(WILLY, queued), undefined, caller)
    ).resolves.toMatchObject({ ok: true, result: { ok: true } })
    expect(tokens.get(WILLY)).not.toBe(stale)
    await expect(
      call('repo.add', params, WILLY, undefined, undefined, stale)
    ).resolves.toMatchObject({ ok: false, error: { message: /fork_caller_token_required/ } })
    await expect(call('repo.add', params, WILLY, undefined, FOREMAN)).resolves.toMatchObject({
      ok: false
    })
    await expect(call('repo.add', params, WILLY)).resolves.toMatchObject({
      ok: true,
      result: { repo: { id: 'continuity-project' } }
    })
  }
  const unmarked = await call('agentSession.send', sendMessage(WILLY), undefined, {
    kind: 'paired-device',
    deviceId: 'unmarked'
  })
  expect(unmarked, JSON.stringify(unmarked)).toMatchObject({
    ok: false,
    error: { message: /assistant_chat_yours/ }
  })
  expect(register).toHaveBeenCalledTimes(2)
})

it('hands a queued marked-phone message to a newly acquired provider of the same native chat', async () => {
  const rig = await createQueuedMessageTestRig({
    sessionId: WILLY,
    agent: 'claude',
    restartable: true,
    hostDeps: { mintSpawnToken: randomUUID },
    location: {
      executionHostId: 'local',
      wslDistro: null,
      workspaceKind: 'folder',
      workspaceId: folderWorkspaceKey(willy.folderWorkspaceId)
    }
  })
  try {
    setStructuredAgentSessionHost(rig.host)
    const adapter = rig.host.deps.adapter
    const acquire = adapter.acquire.bind(adapter)
    const compose = composeStructuredLaunch(
      CLAUDE_STRUCTURED_AGENT,
      {
        store: rig.store,
        resolveWorkspacePath: async () => rig.root,
        resolveBaseEnvironment: async () => ({}),
        resolveAgentEnvironment: async () => ({})
      },
      async () => ({ launch: {}, env: {}, inheritedEnvToDelete: [] })
    )
    vi.spyOn(adapter, 'acquire').mockImplementation(async (input) => {
      const launch = await compose(input)
      expect(forkCallerTokens.resolve(launch.env[FORK_CALLER_TOKEN_ENV])).toMatchObject({
        sessionId: WILLY,
        launchFence: input.fence
      })
      return acquire(input)
    })
    rig.dispatch.mockImplementation(async (input) => {
      await admitStructuredAgentSessionInput(input.admitFreshInput, () => {})
      return { state: 'admitted' }
    })
    const open = await rig.workingSend()
    const stale = forkCallerTokens.envFor(WILLY)[FORK_CALLER_TOKEN_ENV]
    const queued = sendMessage(
      WILLY,
      true,
      rig.store.requireWritableRecord(WILLY).lease.runtimeFence,
      hostTestOperationId()
    )
    const accepted = await call('agentSession.send', queued, undefined, {
      kind: 'paired-device',
      deviceId: 'owners-phone'
    })
    expect(accepted, JSON.stringify(accepted)).toMatchObject({ ok: true, result: { ok: true } })
    await eventually(async () =>
      expect(await rig.drafts()).toContainEqual({
        messageId: queued.envelope.clientOperationId,
        state: 'waiting'
      })
    )
    expect(rig.starts).toHaveBeenCalledTimes(1)
    await rig.settleAccepted(open, 'old-work')
    await eventually(async () =>
      expect((await rig.handoff(queued.envelope.clientOperationId))?.handedOverAt).toBeDefined()
    )
    const submission = await rig.handoff(queued.envelope.clientOperationId)
    expect(submission).toMatchObject({ queuedMessageId: queued.envelope.clientOperationId })
    const item = await (
      await rig.host.journalReads(WILLY)
    ).item(agentJournalSubmissionKey(submission!.clientMessageId))
    expect(item?.body).toMatchObject({ typedBy: { by: 'device', deviceId: 'owners-phone' } })
    const current = forkCallerTokens.resolve(forkCallerTokens.envFor(WILLY)[FORK_CALLER_TOKEN_ENV])
    expect(rig.starts).toHaveBeenCalledTimes(2)
    expect(rig.store.requireWritableRecord(WILLY).providerHandleChain.at(-1)?.origin).toBe(
      'resumed'
    )
    expect(forkCallerTokens.resolve(stale)).toBeNull()
    const originatingOperation = () =>
      current &&
      item &&
      assistantProviderInput(rig.store, current, [item], [submission!])?.operationId
    await eventually(() => expect(originatingOperation()).toBe(submission!.clientMessageId))
    await rig.settleAccepted(submission!.clientMessageId, 'owner-work')
    const extra = rig.send('Outside event follow-up', undefined, {
      internal: true,
      fence: rig.store.requireWritableRecord(WILLY).lease.runtimeFence
    })
    await expect(extra.result).resolves.toMatchObject({ ok: true })
    await eventually(async () =>
      expect((await rig.submission(extra.id))?.handedOverAt).toBeDefined()
    )
    expect(rig.starts).toHaveBeenCalledTimes(2)
    await eventually(() => expect(originatingOperation()).toBeUndefined())
    await rig.settleAccepted(extra.id, 'outside-work')
  } finally {
    await rig.dispose()
  }
})
