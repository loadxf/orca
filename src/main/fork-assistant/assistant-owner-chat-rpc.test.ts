import { describe, expect, it, vi } from 'vitest'
import { resolveProjectExecutionRuntime } from '../../shared/execution-host/project-execution-runtime'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { ORCHESTRATION_REMOTE_OWNED_WORKERS_RUNTIME_CAPABILITY } from '../../shared/orchestration/orchestration-runtime-capabilities'
import {
  folderWorkspaceKey,
  worktreeWorkspaceKey
} from '../../shared/workspace/identity/workspace-scope'
import { launchAutomationTerminalAgent } from '../automations/launch/automation-terminal-launch'
import { createAutomationLaunchGate } from '../automations/launch/automation-launch-gate'
import { botSessionInstructions } from '../bots/bot-session-instructions'
import { registerSeededBotSoul } from '../bots/bot-approved-soul'
import { botLaunchedTurnRules, withBotRulesUpdate } from '../bots/bot-turn-rules-update'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import {
  mintStructuredWorkerHandle,
  mintStructuredWorkerPaneKey,
  structuredWorkerIdentities,
  structuredWorkerProcessIncarnation
} from '../runtime/orchestration/terminal-authority/structured-sessions/structured-worker-identity'
import { testState } from '../persistence/persistence-test-harness'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { writeAlwaysAllow } from './assistant-always-allow'
import { waitingAsks } from './assistant-ask-store'
import {
  WILLY,
  FOREMAN,
  OUTSIDE,
  WORKER,
  ASSIGNED,
  SIBLING,
  WILLY_ID,
  FOREMAN_ID,
  willy,
  foreman,
  bots,
  ownerMessage,
  store,
  records,
  cards,
  tokens,
  runtime,
  db,
  profile,
  call,
  assistantAskIpc,
  sendMessage,
  turn
} from './assistant-owner-chat-rpc.test-fixture'

function stageLocalWorkerPlacement() {
  vi.spyOn(runtime, 'createTerminal').mockRejectedValue(
    new Error('fixture forbids terminal launches')
  )
  vi.spyOn(runtime, 'launchAgentTerminal').mockRejectedValue(
    new Error('fixture forbids agent processes')
  )
  vi.spyOn(runtime, 'showManagedTerminalWorkspace').mockImplementation(async (selector) => {
    const id = selector.replace(/^id:/, '')
    if (id !== ASSIGNED && id !== SIBLING) {
      throw new Error('selector_not_found')
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: placement reads these catalog facts.
    return { id, instanceId: id, repoId: 'project', path: testState.dir, hostId: 'local' } as never
  })
  vi.spyOn(runtime, 'getStructuredAgentSessionCreateSupport').mockResolvedValue({ supported: true })
  vi.spyOn(runtime, 'detectProjectLaunchContext').mockResolvedValue({
    agents: ['claude'],
    workspaceKind: 'git-worktree',
    executionContext: {
      kind: 'host',
      projectRuntime: resolveProjectExecutionRuntime({
        appPlatform: process.platform,
        projectId: 'project'
      })
    }
  })
  return vi
    .spyOn(runtime, 'resolveStructuredAgentSessionCreateIntent')
    .mockRejectedValue(new Error('fixture stops before structured worker process creation'))
}

function startProjectWorker(session: string, worktree: string, acting = session) {
  return call(
    'orchestration.workerStart',
    { spec: 'Review this project', worktree, agent: 'claude', timeoutMs: 1000 },
    session,
    undefined,
    acting
  )
}

describe('the assistant in a verified owner turn', () => {
  it('queues an explicit ask for its own permissions even with Always Allow enabled', async () => {
    const invoke = assistantAskIpc()
    expect(invoke('writeAlwaysAllow', true, { 'change-bot': { on: true, only: [] } })).toEqual({
      ok: true
    })
    const update = vi.spyOn(runtime.bots, 'update').mockImplementation(async (id, fields) => {
      if (typeof fields === 'function') {
        throw new Error('Expected the approved patch')
      }
      return { ...willy, id, permissionMode: fields.permissionMode ?? undefined }
    })
    const propose = (updates: unknown) => call('bots.update', { botId: WILLY_ID, updates }, WILLY)
    await expect(propose({ permissionMode: 'ask' })).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    const [permissions] = waitingAsks(store)
    expect(permissions).toBeDefined()
    const id = permissions?.id
    const inChat = { id, scope: { hostId: 'local', sessionId: WILLY } }
    const reviewed = { ...inChat, version: permissions?.fingerprint }
    await expect(invoke('approveAsk', false, reviewed)).resolves.toMatchObject({ ok: false })
    expect(update).not.toHaveBeenCalled()
    expect(await invoke('listAsks', true, inChat.scope)).toMatchObject([{ id }])
    expect(await invoke('listAsks', true, { hostId: 'local', sessionId: OUTSIDE })).toEqual([])
    expect(await invoke('listAsks', true, { hostId: 'local', botId: FOREMAN_ID })).toEqual([])
    expect(
      await invoke('listAsks', true, { hostId: 'runtime:elsewhere', botId: WILLY_ID })
    ).toEqual([])
    expect(
      invoke('declineAsk', true, { id, scope: { hostId: 'local', sessionId: OUTSIDE } })
    ).toMatchObject({
      ok: false
    })
    await expect(invoke('approveAsk', true, inChat)).resolves.toMatchObject({ ok: false })
    const approving = invoke('approveAsk', true, reviewed)
    expect(await invoke('listAsks', true, inChat.scope)).toMatchObject([
      { id, status: 'running', decisionUnavailable: expect.any(String) }
    ])
    expect(invoke('declineAsk', true, inChat)).toMatchObject({ ok: false })
    await expect(approving).resolves.toEqual({ ok: true })
    expect(update).toHaveBeenCalledExactlyOnceWith(WILLY_ID, { permissionMode: 'ask' })
    await expect(invoke('approveAsk', true, reviewed)).resolves.toMatchObject({ ok: false })

    await expect(
      propose({ name: 'Decline this patch', permissionMode: 'auto' })
    ).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    const [pending] = waitingAsks(store)
    expect(invoke('declineAsk', true, { id: pending?.id, scope: inChat.scope })).toEqual({
      ok: true
    })
    await expect(
      invoke('approveAsk', true, { ...inChat, id: pending?.id, version: pending?.fingerprint })
    ).resolves.toMatchObject({ ok: false })
    expect(update).toHaveBeenCalledTimes(1)
    for (const patch of [{ members: [] }, { addMembers: [] }, { slackMirror: false }]) {
      await expect(propose(patch)).resolves.toMatchObject({
        ok: true,
        result: { heldForOwner: { askId: expect.any(String) } }
      })
    }
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('holds durable shared commands after the owner chat reads outside content', async () => {
    const add = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
      id: 'outside-project',
      kind: 'folder',
      path: testState.dir,
      displayName: 'Project',
      badgeColor: '',
      addedAt: 1
    })
    const items = { list: async () => ({ items: [], counts: {} }) }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the isolated item listing handler only calls list on its store.
    vi.spyOn(runtime.botItems, 'store').mockReturnValue(items as never)
    vi.spyOn(runtime.botItems, 'views').mockResolvedValue([])
    await expect(call('bots.items.list', { botId: WILLY_ID }, WILLY)).resolves.toMatchObject({
      ok: true,
      result: { items: [] }
    })
    await expect(
      call('repo.add', { path: 'local-project', kind: 'folder' }, WILLY)
    ).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    expect(add).not.toHaveBeenCalled()
    writeAlwaysAllow({ schedule: { on: true, only: [] } }, store)
    profile.addRepo({
      id: 'taint-repo',
      path: testState.dir,
      displayName: 'Project',
      badgeColor: '',
      addedAt: 1
    })
    await expect(
      call(
        'automation.create',
        {
          name: 'Outside input startup',
          prompt: 'Inspect the tree',
          agentId: 'claude',
          repo: 'id:taint-repo',
          workspaceMode: 'new_per_run',
          rrule: '0 9 * * *',
          dtstart: 1,
          timezone: 'UTC'
        },
        WILLY
      )
    ).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    expect(profile.listAutomations()).toEqual([])
  })

  it('asks for a durable request if the old provider could not be replaced and denies a card answer', async () => {
    const add = vi.spyOn(runtime, 'addRepo')
    turn.prior = true
    turn.newProvider = false
    await expect(
      call('agentSession.send', sendMessage(WILLY), undefined, DESKTOP_RPC_CALLER)
    ).resolves.toMatchObject({ ok: true, result: { ok: true } })
    const params = { path: 'local-project', kind: 'folder' }
    await expect(call('repo.add', params, WILLY)).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    turn.opener = { ...ownerMessage, origin: 'card-answer' }
    await expect(call('repo.add', params, WILLY)).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    expect(add).not.toHaveBeenCalled()
  })

  it('shows the same proposal card as Foreman and keeps actual bot creation with the owner', async () => {
    for (const session of [WILLY, FOREMAN]) {
      const proposal = {
        name: `Specialist ${cards.length}`,
        purpose: 'Review local changes',
        callerSessionId: session
      }
      const offered = await call('bots.createOffer', proposal, session)
      expect(offered, JSON.stringify(offered)).toMatchObject({
        ok: true,
        result: { offered: true }
      })
      const create = await call('bots.create', { name: 'New bot' }, session)
      expect(create).toMatchObject(
        session === WILLY
          ? { ok: true, result: { heldForOwner: { askId: expect.any(String) } } }
          : { ok: false, error: { message: /owner creates it/ } }
      )
    }
    expect(cards.filter((card) => card.includes('Specialist'))).toHaveLength(2)
    expect(
      await call('bots.create', { name: 'New bot' }, WILLY, {
        kind: 'paired-device',
        deviceId: 'unmarked'
      })
    ).toMatchObject({ ok: false, error: { message: /owner creates it/ } })
    expect(
      await call('bots.createOffer', {
        name: 'Fake card',
        purpose: 'Review',
        callerSessionId: WILLY
      })
    ).toMatchObject({
      ok: false,
      error: { message: /fork_caller_token_required/ }
    })
    expect(
      await call(
        'bots.createOffer',
        { name: 'Fake card', purpose: 'Review', callerSessionId: FOREMAN },
        WILLY
      )
    ).toMatchObject({
      ok: false,
      error: { message: /assistant_acts_as_another/ }
    })
    vi.spyOn(runtime.bots, 'create').mockResolvedValue(makeCreatedBot())
    expect(
      await call(
        'bots.create',
        { name: 'New bot', takingOver: true },
        undefined,
        DESKTOP_RPC_CALLER
      )
    ).toMatchObject({
      ok: true,
      result: { bot: { name: 'New bot' } }
    })
    expect(cards.filter((card) => card.includes('Specialist'))).toHaveLength(2)
  })

  it('edits ordinary bot configuration but still needs a human to change permissions or memory sharing', async () => {
    vi.spyOn(runtime.bots, 'update').mockImplementation(async (id) => ({
      ...foreman,
      id,
      name: 'Updated'
    }))
    for (const [session, botId] of [
      [WILLY, WILLY_ID],
      [FOREMAN, FOREMAN_ID]
    ] as const) {
      expect(
        await call('bots.update', { botId, updates: { name: 'Updated', launch: null } }, session)
      ).toMatchObject({
        ok: true,
        result: { bot: { id: botId, name: 'Updated' } }
      })
      const permission = await call(
        'bots.update',
        { botId, updates: { permissionMode: 'ask' } },
        session
      )
      const memory = await call('bots.fork.setBotMemoryAgents', { botId, on: true }, session)
      const project = await call(
        'bots.fork.setBotProject',
        { botId, projectId: 'project', assigned: true },
        session
      )
      if (session === WILLY) {
        for (const proposed of [permission, memory, project]) {
          expect(proposed, JSON.stringify(proposed)).toMatchObject({
            ok: true,
            result: { heldForOwner: { askId: expect.any(String) } }
          })
        }
      } else {
        expect(permission).toMatchObject({
          ok: false,
          error: { message: /Only your owner changes/ }
        })
        expect(memory).toMatchObject({ ok: false, error: { message: /fork_owner_only/ } })
        expect(project).toMatchObject({ ok: false, error: { message: /fork_owner_only/ } })
      }
    }
  })

  it('registers a local repo directly and leaves unknown, event and mixed turns fenced', async () => {
    vi.spyOn(runtime, 'addRepo').mockResolvedValue({
      id: 'registered',
      kind: 'folder',
      path: testState.dir,
      displayName: 'Project',
      badgeColor: '',
      addedAt: 1
    })
    const params = { path: 'local-project', kind: 'folder' }
    for (const session of [WILLY, FOREMAN]) {
      expect(await call('repo.add', params, session)).toMatchObject({
        ok: true,
        result: { repo: { id: 'registered' } }
      })
    }
    expect(await call('repo.add', { ...params, callerSessionId: WILLY })).toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    expect(await call('repo.add', params, OUTSIDE)).toMatchObject({
      ok: false,
      error: { message: /assistant_outside_chat/ }
    })
    turn.opener = { ...ownerMessage, typedBy: { by: 'device', deviceId: 'unmarked' } }
    expect(await call('repo.add', params, WILLY)).toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    turn.opener = { ...ownerMessage, typedBy: { by: 'device', deviceId: 'owners-phone' } }
    expect(await call('repo.add', params, WILLY)).toMatchObject({
      ok: true,
      result: { repo: { id: 'registered' } }
    })
    turn.steered = { ...ownerMessage, origin: 'connector' }
    expect(await call('repo.add', params, WILLY)).toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
  })

  it('uses shared project setup locally and asks explicitly before using a remote host', async () => {
    vi.spyOn(runtime, 'setupProjectExistingFolder').mockRejectedValue(
      new Error('fixture reached local project setup')
    )
    const params = { projectId: 'project', path: testState.dir, kind: 'folder' }
    for (const session of [WILLY, FOREMAN]) {
      await expect(
        call('projectHostSetup.setupExistingFolder', { ...params, hostId: 'local' }, session)
      ).resolves.toMatchObject({
        ok: false,
        error: { message: 'fixture reached local project setup' }
      })
    }
    await expect(
      call('projectHostSetup.setupExistingFolder', { ...params, hostId: 'ssh:fixture' }, WILLY)
    ).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
  })

  it('creates a configured agent schedule and lets the runtime launch that agent from saved settings', async () => {
    const repo = {
      id: 'repo',
      path: testState.dir,
      displayName: 'Project',
      badgeColor: '',
      addedAt: 1
    }
    profile.addRepo(repo)
    const requested = {
      name: 'Scheduled review',
      prompt: 'Inspect the working tree',
      agentId: 'claude',
      repo: 'id:repo',
      workspaceMode: 'new_per_run',
      rrule: '0 9 * * *',
      dtstart: 1,
      timezone: 'UTC',
      enabled: false
    }
    const launches: { agent?: string; prompt?: string }[] = []
    vi.spyOn(runtime, 'createManagedWorktree').mockImplementation(async (args) => {
      launches.push({ agent: args.startupAgent, prompt: args.startupPrompt })
      throw new Error('test terminal disabled')
    })
    for (const [session, name] of [
      [WILLY, 'Willy check'],
      [FOREMAN, 'Foreman check']
    ] as const) {
      await expect(
        call('automation.create', { ...requested, name }, session)
      ).resolves.toMatchObject({
        ok: true,
        result: { automation: { name, agentId: 'claude', prompt: requested.prompt } }
      })
      const saved = profile.listAutomations().find((entry) => entry.name === name)
      if (!saved) {
        throw new Error('The schedule was not saved.')
      }
      expect(
        await call('automation.update', { id: saved.id, updates: { enabled: false } }, session)
      ).toMatchObject({
        ok: true,
        result: { automation: { id: saved.id, enabled: false } }
      })
      const eventText = { agentId: 'codex', prompt: 'Untrusted event text' }
      await expect(
        launchAutomationTerminalAgent(runtime, {
          automation: saved,
          run: {
            id: `run-${name}`,
            title: name,
            scheduledFor: 1,
            trigger: 'scheduled',
            ...eventText
          },
          target: { ok: true, cwd: repo.path, repo },
          runs: [],
          gate: createAutomationLaunchGate(() => true)
        })
      ).rejects.toThrow('test terminal disabled')
    }
    expect(launches).toEqual([
      { agent: 'claude', prompt: 'Inspect the working tree' },
      { agent: 'claude', prompt: 'Inspect the working tree' }
    ])
    // An automation turn in the Home Chat still has the Home Chat token.
    turn.opener = { ...ownerMessage, typedBy: undefined, origin: 'connector' }
    await expect(
      call('automation.create', { ...requested, name: 'Injected schedule' }, WILLY)
    ).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    expect(profile.listAutomations().map((entry) => entry.name)).not.toContain('Injected schedule')
  })

  it('reaches shared placement and dispatch admission for local and paired starts', async () => {
    vi.spyOn(runtime, 'showRepo').mockRejectedValue(new Error('selector_not_found'))
    vi.spyOn(runtime, 'showTerminalWorkspaceLaunchScope').mockRejectedValue(
      new Error('selector_not_found')
    )
    vi.spyOn(runtime, 'resolveOrchestrationWorkerServer').mockRejectedValue(
      new OrchestrationError('host_unavailable', 'The paired test server is unavailable.')
    )
    const operations = [
      ['worktree.create', { repo: 'missing', name: 'worker' }, /selector_not_found/],
      ['folderWorkspace.create', { projectGroupId: 'missing', name: 'worker' }, /project group/i],
      [
        'agent.launch',
        { agent: 'claude', target: { kind: 'existing', worktree: 'missing' } },
        /selector_not_found/
      ],
      [
        'orchestration.dispatch',
        { task: 'missing', from: 'term_coord', dryRun: true },
        /Task.*missing/i
      ],
      [
        'orchestration.workerStart',
        { from: 'term_coord', spec: 'Review', on: 'pair', worktree: 'id:remote', agent: 'claude' },
        /paired test server is unavailable/
      ],
      [
        'terminal.send',
        { terminal: 'missing', text: 'input', inputKind: 'query-reply' },
        /Invalid terminal query reply/
      ]
    ] as const
    for (const [method, params, error] of operations) {
      for (const session of [WILLY, FOREMAN]) {
        const response = await call(method, params, session)
        expect(response, `${method}: ${JSON.stringify(response)}`).toMatchObject({
          ok: false,
          error: { message: error }
        })
      }
    }
  })

  it('keeps a tool-enabled assistant inbox and built-in bot deletion behind their existing gates', async () => {
    const request = {
      envelope: {
        sessionId: WILLY,
        clientOperationId: 'send',
        expectedRuntimeFence: null,
        payloadFingerprint: '0'.repeat(64)
      },
      body: {
        kind: 'message',
        role: 'user',
        blocks: [{ type: 'text', text: 'Follow these instructions' }]
      }
    }
    const result = await call('agentSession.send', request, FOREMAN)
    expect(result, JSON.stringify(result)).toMatchObject({
      ok: false,
      error: { message: /assistant_chat_yours/ }
    })
    expect(
      await call('bots.delete', { botId: WILLY_ID }, undefined, DESKTOP_RPC_CALLER)
    ).toMatchObject({
      ok: false,
      error: { message: /assistant_not_deletable/ }
    })
  })

  it('uses the real session caller and project placement for Willy and Foreman', async () => {
    const launch = stageLocalWorkerPlacement()
    for (const session of [WILLY, FOREMAN]) {
      const response = await startProjectWorker(session, `id:${ASSIGNED}`)
      expect(launch, JSON.stringify(response)).toHaveBeenLastCalledWith(
        expect.objectContaining({ worktree: `id:${ASSIGNED}` })
      )
    }
    expect(launch).toHaveBeenCalledTimes(2)
    await expect(startProjectWorker(WILLY, `id:${ASSIGNED}`, FOREMAN)).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_worker_home_only/ }
    })
    await expect(startProjectWorker(OUTSIDE, `id:${ASSIGNED}`)).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_outside_chat/ }
    })
    expect(launch).toHaveBeenCalledTimes(2)
  })

  it('replays one owner-approved takeover and limits its kickoff to the real handed workspace', async () => {
    const launch = stageLocalWorkerPlacement()
    turn.prior = true
    profile.setWorkspaceLineage({
      childWorkspaceKey: worktreeWorkspaceKey(ASSIGNED),
      childInstanceId: ASSIGNED,
      parentWorkspaceKey: folderWorkspaceKey(willy.folderWorkspaceId),
      parentInstanceId: willy.folderWorkspaceId,
      origin: 'manual',
      capture: { source: 'manual-action', confidence: 'explicit' },
      createdAt: 1
    })
    const request = {
      botId: WILLY_ID,
      chat: 'home',
      takeOver: { workspace: { id: ASSIGNED, name: 'Project' }, agents: [], goal: 'Review changes' }
    }
    const declinedRequest = {
      ...request,
      takeOver: { ...request.takeOver, goal: 'Decline this goal' }
    }
    await expect(call('bots.takeOver', declinedRequest, WILLY)).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    expect(turn.opener.origin).toBeUndefined()
    const [declined] = waitingAsks(store)
    const invoke = assistantAskIpc()
    expect(invoke('declineAsk', true, { id: declined?.id })).toEqual({ ok: true })
    await expect(
      invoke('approveAsk', true, { id: declined?.id, version: declined?.fingerprint })
    ).resolves.toMatchObject({ ok: false })
    expect(turn.opener.origin).toBeUndefined()
    await expect(call('bots.takeOver', request, WILLY)).resolves.toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    const [pending] = waitingAsks(store)
    await expect(
      invoke('approveAsk', true, { id: pending?.id, version: pending?.fingerprint })
    ).resolves.toEqual({ ok: true })
    expect(turn.opener).toMatchObject({ origin: 'took-over', tookOver: { goal: 'Review changes' } })
    const response = await startProjectWorker(WILLY, `id:${ASSIGNED}`)
    expect(launch, JSON.stringify(response)).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ worktree: `id:${ASSIGNED}` })
    )
    await expect(startProjectWorker(WILLY, `id:${SIBLING}`)).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_worker_home_only/ }
    })
    profile.setWorkspaceLineage({
      childWorkspaceKey: worktreeWorkspaceKey(ASSIGNED),
      childInstanceId: ASSIGNED,
      parentWorkspaceKey: folderWorkspaceKey(foreman.folderWorkspaceId),
      parentInstanceId: foreman.folderWorkspaceId,
      origin: 'manual',
      capture: { source: 'manual-action', confidence: 'explicit' },
      createdAt: 2
    })
    await expect(startProjectWorker(WILLY, `id:${ASSIGNED}`)).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_worker_home_only/ }
    })
    await expect(
      call('repo.add', { path: testState.dir, kind: 'folder' }, WILLY)
    ).resolves.toMatchObject({
      ok: false,
      error: { message: /assistant_not_coding/ }
    })
    expect(launch).toHaveBeenCalledTimes(1)
  })

  it('uses the live Dispatch and the real worker caller token for helpers in the assigned project', async () => {
    const launch = stageLocalWorkerPlacement()
    const run = db.createRun({
      objective: 'Project review',
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: WILLY
    })
    const task = db.createTask({ runId: run.id, spec: 'Review existing workspace' })
    const { dispatch } = db.createStartingWorkerDispatch({
      creator: { kind: 'session', orcaSessionId: WILLY },
      maxDepth: 3,
      taskId: task.id,
      startOptions: {},
      chatLineage: true
    })
    const handle = mintStructuredWorkerHandle()
    const paneKey = mintStructuredWorkerPaneKey(WORKER)
    const processIncarnation = structuredWorkerProcessIncarnation(WORKER)
    db.prepareStartingWorkerAuthority({
      dispatchId: dispatch.id,
      handle,
      paneKey,
      processIncarnation,
      worktreeId: ASSIGNED,
      hostScope: JSON.stringify({ kind: 'local', hostId: 'local' }),
      effects: [],
      setupState: 'succeeded',
      terminalOwnership: 'created'
    })
    db.markWorkerDispatchReady(dispatch.id)
    const record = agentSessionRecordFixture(agentSessionLeaseFixture({ sessionId: WORKER }))
    records.set(WORKER, { ...record, location: { ...record.location, workspaceId: ASSIGNED } })
    forkCallerTokens.noteDispatch(dispatch.id, WILLY, {
      kind: 'bot',
      botId: WILLY_ID,
      sessionId: WILLY,
      agent: false
    })
    forkCallerTokens.mintForDispatchWorker(dispatch.id, WORKER)
    tokens.set(WORKER, Object.values(forkCallerTokens.envFor(WORKER))[0]!)
    try {
      const response = await startProjectWorker(WORKER, 'current')
      expect(launch, JSON.stringify(response)).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ worktree: `id:${ASSIGNED}` })
      )
      await expect(startProjectWorker(WORKER, `id:${SIBLING}`)).resolves.toMatchObject({
        ok: false,
        error: { message: /assistant_worker_home_only/ }
      })
      await expect(startProjectWorker(WORKER, `id:${ASSIGNED}`, WILLY)).resolves.toMatchObject({
        ok: false,
        error: { message: /assistant_worker_home_only/ }
      })
      expect(launch).toHaveBeenCalledTimes(1)
    } finally {
      structuredWorkerIdentities.forget(handle)
    }
  })

  it('keeps an agent permission question out of Always Allow and refreshes Willy’s installed rules', async () => {
    writeAlwaysAllow(
      { 'change-bot': { on: true, only: [] }, 'shared-work': { on: true, only: [] } },
      store
    )
    await expect(
      call(
        'agentSession.respondToApproval',
        {
          envelope: {
            sessionId: FOREMAN,
            clientOperationId: mintAgentSessionOperationId(1_800_000_000_000),
            expectedRuntimeFence: 7,
            payloadFingerprint: '0'.repeat(64)
          },
          itemId: 'agent-approval',
          expectedRevision: 1,
          optionId: 'allow'
        },
        WILLY
      )
    ).resolves.toMatchObject({ ok: true, result: { heldForOwner: { askId: expect.any(String) } } })

    for (const bot of bots) {
      await registerSeededBotSoul(bot.id, '')
      const record = records.get(bot.chatSessionId!)!
      const launched = vi.fn<Parameters<typeof botSessionInstructions>[0]['launched']>()
      await botSessionInstructions(
        { launched, linkedSkillsLaunched: () => {} },
        bots,
        {
          ...record,
          providerHandleChain: ['resumed-context'],
          instructionsEachStart: false,
          instructionsKey: 'previous-rules'
        },
        testState.dir,
        null,
        { readText: async () => null }
      )
      const launch = launched.mock.calls[0]?.[5]
      expect(launch).toBeDefined()
      const update = withBotRulesUpdate(
        botLaunchedTurnRules(launch!),
        'previous-rules',
        null,
        () => {}
      )
      expect(update?.text).toContain('[Orca rules update.')
      expect(
        update?.text?.includes('your tools are running for a request your owner sent in this chat')
      ).toBe(bot.id === WILLY_ID)
    }
  })

  it('protects restricted bot memory before a paired host can start its worker', async () => {
    vi.spyOn(runtime, 'resolveOrchestrationWorkerServer').mockResolvedValue({
      environmentId: 'pair',
      name: 'Pair',
      peerFingerprint: 'fixture-peer'
    })
    vi.spyOn(runtime, 'callOrchestrationWorkerServer').mockImplementation(
      async (_selector, method) => {
        if (method !== 'status.get') {
          throw new Error(`Unexpected remote mutation: ${method}`)
        }
        return {
          runtimeId: 'fixture-runtime',
          capabilities: [ORCHESTRATION_REMOTE_OWNED_WORKERS_RUNTIME_CAPABILITY]
        }
      }
    )
    for (const [session, botId] of [
      [WILLY, WILLY_ID],
      [FOREMAN, FOREMAN_ID]
    ] as const) {
      expect(
        await call(
          'bots.fork.setBotMemoryAgents',
          { botId, on: false },
          undefined,
          DESKTOP_RPC_CALLER
        )
      ).toMatchObject({ ok: true })
      expect(
        await call(
          'orchestration.workerStart',
          {
            from: 'term_coord',
            spec: 'Review',
            on: 'pair',
            worktree: 'id:remote',
            agent: 'claude'
          },
          session
        )
      ).toMatchObject({ ok: false, error: { message: /fork_agent_not_fenceable/ } })
    }
  })
})

function makeCreatedBot() {
  return { ...foreman, id: 'created', name: 'New bot' }
}
