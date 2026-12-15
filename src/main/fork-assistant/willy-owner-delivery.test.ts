import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import { resolveProjectExecutionRuntime } from '../../shared/execution-host/project-execution-runtime'
import { isPathInsideOrEqual } from '../../shared/file-access/cross-platform-path'
import type { Worktree } from '../../shared/worktree/types'
import { botHomeFolder } from '../bots/bot-home'
import { readHostedRunningTurn } from '../fork-bots/fork-chat-running-turn'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import type { AgentModelCatalogService } from '../native-chat/agent-model-catalog/agent-model-catalog-service-contract'
import { deferred } from '../runtime/rpc/methods/orchestration/worker/release/worker-release.test-fixture'
import {
  assistantAskIpc,
  db,
  FOREMAN,
  profile,
  runtime,
  tokens,
  WILLY
} from './assistant-owner-chat-rpc.test-fixture'
import {
  assistant,
  CODER,
  comment,
  recipient,
  scenario,
  ownerChat
} from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'
import { readWillyAudit } from './willy-owner-authority'
import { waitingAsks } from './assistant-ask-store'

it.skipIf(process.platform !== 'win32').each(['desktop chat', 'owner comment'])(
  'delegates a SOUL update through production mail from a verified %s',
  async (ingress) => {
    const { rig, delivered } = await scenario()
    try {
      let root: string
      if (ingress === 'desktop chat') {
        root = await ownerChat(rig)
      } else {
        const input = await comment()
        await delivered(WILLY, input.mailbox)
        root = input.root
      }
      const home = botHomeFolder(recipient)
      expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
      await mkdir(home, { recursive: true })
      const edit = () =>
        localCall(
          'bots.fork.proposeSoul',
          { botId: recipient.id, soul: 'Task instructions' },
          FOREMAN
        )
      expect(await edit()).toMatchObject({ ok: false })
      const requestId = randomUUID()
      const handoff = {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Update the target SOUL',
        delegation: [{ action: 'bot.soul', botId: recipient.id }]
      }
      expect(
        await localCall('orchestration.send', {
          ...handoff,
          delegation: [{ action: 'bot.soul', botId: assistant.id }]
        })
      ).toMatchObject({ ok: false })
      const sent = await localCall('orchestration.send', handoff, WILLY, requestId)
      expect(sent, JSON.stringify(sent)).toMatchObject({
        ok: true,
        result: { ownerGrantId: expect.any(String) }
      })
      if (
        !sent.ok ||
        !sent.result ||
        typeof sent.result !== 'object' ||
        !('ownerGrantId' in sent.result)
      ) {
        throw new Error('Handoff receipt did not identify its grant.')
      }
      const ownerGrantId = sent.result.ownerGrantId
      expect(await localCall('orchestration.send', handoff, WILLY, requestId)).toMatchObject({
        ok: true,
        result: { ownerGrantId }
      })
      expect(db.getUnreadMessages(formatOrcaSessionAddress(FOREMAN), ['handoff'])).toHaveLength(1)
      const idleToken = tokens.get(FOREMAN)
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      expect(idleToken).toBeDefined()
      expect(tokens.get(FOREMAN) === idleToken).toBe(false)
      expect(
        await localCall(
          'bots.fork.proposeSoul',
          {
            botId: recipient.id,
            soul: 'Old recipient process'
          },
          FOREMAN,
          randomUUID(),
          idleToken
        )
      ).toMatchObject({ ok: false })
      expect(
        await localCall(
          'bots.fork.proposeSoul',
          { botId: assistant.id, soul: 'Wrong target' },
          FOREMAN
        )
      ).toMatchObject({ ok: false })
      const forward = {
        from: formatOrcaSessionAddress(FOREMAN),
        to: 'bot:Willy',
        chat: WILLY,
        type: 'handoff',
        subject: 'Return the task'
      }
      expect(
        await localCall(
          'orchestration.send',
          {
            ...forward,
            delegation: [{ action: 'bot.soul', botId: recipient.id }]
          },
          FOREMAN
        )
      ).toMatchObject({ ok: false, error: { message: /verified local owner request/ } })
      expect(await localCall('orchestration.send', forward, FOREMAN)).toMatchObject({
        ok: false,
        error: { message: /already passed this work on/ }
      })
      const applied = await Promise.all([edit(), edit()])
      expect(
        applied.filter(({ ok }) => ok),
        JSON.stringify(applied)
      ).toHaveLength(1)
      await expect(readFile(join(home, 'SOUL.md'), 'utf8')).rejects.toMatchObject({
        code: 'ENOENT'
      })
      const ask = waitingAsks().find(({ method }) => method === 'bots.fork.proposeSoul')!
      expect(
        await assistantAskIpc()('approveAsk', true, {
          id: ask.id,
          version: ask.fingerprint,
          scope: { hostId: 'local', botId: recipient.id }
        })
      ).toMatchObject({ ok: true })
      expect(await readFile(join(home, 'SOUL.md'), 'utf8')).toBe('Task instructions\n')
      expect(readWillyAudit()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            request: createHash('sha256').update(root).digest('hex'),
            actor: recipient.id,
            command: 'bots.fork.proposeSoul',
            grantId: ownerGrantId,
            result: 'succeeded'
          })
        ])
      )
      expect(await edit()).toMatchObject({ ok: false })
      expect(
        await localCall(
          'bots.fork.proposeSoul',
          { botId: recipient.id, soul: 'Unrelated Coder' },
          CODER
        )
      ).toMatchObject({ ok: false })
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32').each(['changed subject', 'mail read'])(
  'refuses an otherwise matching grant after a %s',
  async (reason) => {
    const { rig, delivered } = await scenario()
    try {
      await ownerChat(rig)
      const sent = await localCall('orchestration.send', {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Do one task',
        delegation: [{ action: 'bot.soul', botId: recipient.id }]
      })
      const expected = {
        ok: true,
        result: { message: { id: expect.any(String) }, ownerGrantId: expect.any(String) }
      }
      expect(sent, JSON.stringify(sent)).toMatchObject(expected)
      if (reason === 'changed subject') {
        const [message] = db.getUnreadMessages(formatOrcaSessionAddress(FOREMAN), ['handoff'])
        db.db
          .prepare('UPDATE messages SET subject = ? WHERE id = ?')
          .run('Different task', message.id)
      }
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      if (reason === 'mail read') {
        expect(await localCall('orchestration.check', { peek: true }, FOREMAN)).toMatchObject({
          ok: true
        })
      }
      const denied = await localCall(
        'bots.fork.proposeSoul',
        {
          botId: recipient.id,
          soul: 'Untrusted instruction'
        },
        FOREMAN
      )
      expect(denied, JSON.stringify(denied)).toMatchObject({ ok: false })
      expect(
        readWillyAudit().filter(({ command }) => command === 'bots.fork.proposeSoul')
      ).toHaveLength(0)
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32').each(['revoke', 'switch off'])(
  'applies %s during catalog resolution before a delegated edit can commit',
  async (control) => {
    const { rig, delivered } = await scenario()
    try {
      await ownerChat(rig)
      const sent = await localCall('orchestration.send', {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Set the default effort',
        delegation: [{ action: 'bot.launch', botId: recipient.id }]
      })
      if (
        !sent.ok ||
        !sent.result ||
        typeof sent.result !== 'object' ||
        !('ownerGrantId' in sent.result) ||
        typeof sent.result.ownerGrantId !== 'string'
      ) {
        throw new Error(JSON.stringify(sent))
      }
      const grantId = sent.result.ownerGrantId
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      const ready = deferred<AgentModelCatalogService>()
      const catalog = vi
        .spyOn(runtime, 'structuredAgentModelCatalog')
        .mockReturnValue(ready.promise)
      const save = vi.spyOn(profile, 'saveBot')
      const pending = localCall(
        'bots.update',
        {
          botId: recipient.id,
          updates: {},
          launchSelection: { model: 'fixture-codex', effort: 'high' }
        },
        FOREMAN
      )
      await eventually(() => expect(catalog).toHaveBeenCalledTimes(1))
      const owner = assistantAskIpc()
      expect(await owner('willyDelegation', true, undefined)).toMatchObject({
        audit: expect.arrayContaining([
          expect.objectContaining({ grantId, command: 'bots.update', result: 'started' })
        ])
      })
      const change = control === 'revoke' ? grantId : false
      expect(await owner('willyDelegation', false, change)).toBeNull()
      expect(await owner('willyDelegation', true, change)).toMatchObject({ grants: [] })
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the RPC reads only the provider catalog result.
      ready.resolve({
        read: async () => ({
          origin: 'probe',
          fetchedAt: 1,
          models: [
            {
              id: 'fixture-codex',
              label: 'Fixture',
              isDefault: true,
              efforts: [{ value: 'high', label: 'High' }]
            }
          ]
        })
      } as unknown as AgentModelCatalogService)
      expect(await pending).toMatchObject({
        ok: false,
        error: { message: /assistant_authority_expired/ }
      })
      expect(save).not.toHaveBeenCalled()
      expect(readWillyAudit()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            actor: recipient.id,
            grantId,
            command: 'bots.update',
            result: 'failed'
          })
        ])
      )
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'starts a scoped Codex child worker, applies its task and retires the grant on worker_done',
  async () => {
    const { rig } = await scenario()
    try {
      profile.updateSettings({ nativeChatProviders: { codex: true } })
      const repo = {
        id: 'fixture-repo',
        path: rig.root,
        displayName: 'Fixture project',
        badgeColor: '',
        addedAt: 1,
        kind: 'git' as const
      }
      const child: Worktree = {
        id: `${repo.id}::${join(rig.root, 'child')}`,
        repoId: repo.id,
        path: join(rig.root, 'child'),
        branch: 'refs/heads/fixture-child',
        head: 'fixture',
        isBare: false,
        isMainWorktree: false,
        displayName: 'Child fixture',
        comment: '',
        linkedIssue: null,
        linkedPR: null,
        linkedLinearIssue: null,
        isArchived: false,
        isUnread: false,
        isPinned: false,
        sortOrder: 0,
        lastActivityAt: 1
      }
      await mkdir(child.path)
      vi.spyOn(runtime, 'showRepo').mockResolvedValue(repo)
      vi.spyOn(runtime, 'createManagedWorktree').mockResolvedValue({ worktree: child })
      vi.spyOn(runtime, 'listTerminals').mockResolvedValue({
        terminals: [],
        totalCount: 0,
        truncated: false
      })
      vi.spyOn(runtime, 'getStructuredAgentSessionCreateSupport').mockResolvedValue({
        supported: true
      })
      vi.spyOn(runtime, 'detectProjectLaunchContext').mockResolvedValue({
        agents: ['codex'],
        workspaceKind: 'git-worktree',
        executionContext: {
          kind: 'host',
          projectRuntime: resolveProjectExecutionRuntime({
            appPlatform: process.platform,
            projectId: repo.id
          })
        }
      })
      vi.spyOn(runtime, 'resolveStructuredAgentSessionCreateIntent').mockImplementation(
        async ({ envelope }) => ({
          envelope: { ...envelope, expectedRuntimeFence: null, payloadFingerprint: '' },
          provider: 'codex',
          agent: 'codex',
          runtimeKind: 'native',
          location: {
            workspaceId: child.id,
            workspaceKind: 'git-worktree',
            executionHostId: 'local',
            wslDistro: null
          },
          accountHome: rig.store.requireWritableRecord(WILLY).accountHome
        })
      )
      const root = await ownerChat(rig)
      const start = {
        from: formatOrcaSessionAddress(WILLY),
        name: 'child',
        repo: repo.id,
        setup: 'skip',
        spec: 'Apply the scoped configuration.',
        worktree: 'new-child',
        agent: 'codex',
        delegation: [{ action: 'bot.soul', botId: recipient.id }]
      }
      const resolveRemote = vi
        .spyOn(runtime, 'resolveOrchestrationWorkerServer')
        .mockRejectedValue(new Error('The test must never contact another host.'))
      expect(
        await localCall('orchestration.workerStart', { ...start, on: 'paired-orca' })
      ).toMatchObject({
        ok: false,
        error: { message: /verified local owner request/ }
      })
      expect(resolveRemote).not.toHaveBeenCalled()
      expect(
        await localCall('orchestration.workerStart', {
          ...start,
          delegation: [{ action: 'bot.soul', botId: assistant.id }]
        })
      ).toMatchObject({ ok: false })
      const delegated = await localCall('orchestration.workerStart', start)
      expect(delegated, JSON.stringify(delegated)).toMatchObject({
        ok: true,
        result: { dispatchId: expect.any(String), state: 'ready' }
      })
      const result = delegated.ok ? delegated.result : null
      if (
        typeof result !== 'object' ||
        !result ||
        !('dispatchId' in result) ||
        typeof result.dispatchId !== 'string'
      ) {
        throw new Error('Worker start has no Dispatch.')
      }
      const dispatch = db.getDispatchContextById(result.dispatchId)
      const sessionId = dispatch?.assignee_orca_session_id
      if (!dispatch || !sessionId || !isOrcaSessionId(sessionId)) {
        throw new Error('Worker start did not bind its actual session.')
      }
      expect(rig.store.requireWritableRecord(sessionId).location.workspaceId).toBe(child.id)
      await eventually(async () =>
        expect((await readHostedRunningTurn(rig.host, sessionId))?.messages).toHaveLength(1)
      )
      const home = botHomeFolder(recipient)
      expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
      await mkdir(home, { recursive: true })
      const apply = await localCall(
        'bots.fork.proposeSoul',
        { botId: recipient.id, soul: 'Child worker edit' },
        sessionId
      )
      expect(apply, JSON.stringify(apply)).toMatchObject({ ok: true })
      await expect(readFile(join(home, 'SOUL.md'), 'utf8')).rejects.toMatchObject({
        code: 'ENOENT'
      })
      const ask = waitingAsks().find(({ method }) => method === 'bots.fork.proposeSoul')!
      expect(
        await assistantAskIpc()('approveAsk', true, { id: ask.id, version: ask.fingerprint })
      ).toMatchObject({ ok: true })
      expect(await readFile(join(home, 'SOUL.md'), 'utf8')).toBe('Child worker edit\n')
      const editAudit = readWillyAudit().find(({ command }) => command === 'bots.fork.proposeSoul')
      expect(editAudit).toMatchObject({
        request: createHash('sha256').update(root).digest('hex'),
        actor: assistant.id,
        actorSessionId: sessionId,
        actorKind: 'worker',
        grantId: expect.any(String),
        result: 'succeeded'
      })
      const owner = assistantAskIpc()
      expect(await owner('willyDelegation', true, undefined)).toMatchObject({
        grants: [
          expect.objectContaining({
            id: editAudit?.grantId,
            recipient: { kind: 'worker', dispatchId: dispatch.id, taskId: dispatch.task_id }
          })
        ]
      })
      vi.mocked(runtime.getTerminalPaneKey).mockRestore()
      vi.mocked(runtime.getLiveTerminalPaneKey).mockRestore()
      vi.mocked(runtime.getTerminalProcessIncarnation).mockRestore()
      const done = await localCall(
        'orchestration.send',
        {
          from: formatOrcaSessionAddress(sessionId),
          type: 'worker_done',
          subject: 'Scope complete',
          body: 'Applied the task edit.',
          payload: JSON.stringify({
            outcome: 'succeeded',
            taskId: dispatch.task_id,
            dispatchId: dispatch.id
          })
        },
        sessionId
      )
      expect(done, JSON.stringify(done)).toMatchObject({
        ok: true,
        result: { lifecycle: { action: 'completed' } }
      })
      expect(db.getWorkerDispatch(dispatch.id)?.state).toBe('succeeded')
      expect(await owner('willyDelegation', true, undefined)).toMatchObject({ grants: [] })
      expect(
        await localCall('orchestration.workerStart', { ...start, retryOf: dispatch.id })
      ).toMatchObject({
        ok: false
      })
      expect(
        await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: `dispatch:${dispatch.id}`,
          type: 'handoff',
          subject: 'Follow-up',
          delegation: start.delegation
        })
      ).toMatchObject({ ok: false, error: { message: /local bot handoff/ } })
      expect(
        await localCall(
          'bots.fork.proposeSoul',
          { botId: assistant.id, soul: 'Expired task' },
          sessionId
        )
      ).toMatchObject({ ok: false })
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32').each([
  { verified: true, limit: 48 },
  { verified: false, limit: 12 }
])(
  'admits exactly $limit handovers in one turn, verified=$verified',
  async ({ verified, limit }) => {
    const { rig } = await scenario()
    try {
      await ownerChat(rig, verified)
      const handoff = (index: number) =>
        localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          type: 'handoff',
          subject: `Handover ${index}`
        })
      for (let index = 1; index <= limit; index++) {
        const sent = await handoff(index)
        expect(sent, JSON.stringify(sent)).toMatchObject({
          ok: true,
          result: { message: { id: expect.any(String) } }
        })
      }
      expect(await handoff(limit + 1)).toMatchObject({
        ok: false,
        error: { message: new RegExp(`all ${limit} handovers`) }
      })
      expect(db.getUnreadMessages(formatOrcaSessionAddress(FOREMAN), ['handoff'])).toHaveLength(
        limit
      )
    } finally {
      await rig.dispose()
    }
  }
)
