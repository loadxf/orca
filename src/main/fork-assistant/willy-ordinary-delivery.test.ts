import { createHash, randomUUID } from 'node:crypto'
import { testState } from '../persistence/persistence-test-harness'
import { expect, it, vi } from 'vitest'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { activeProviderContext } from '../../shared/agent-session/conversation-context/agent-session-provider-context'
import { isStandaloneWillyRequest } from './willy-clean-provider-context'
import { assistantChatTaintTime } from './assistant-always-allow'
import { RPC_PARAMS_BY_METHOD } from '../../shared/rpc-contract/rpc-params-catalog.generated'
import { getMainHttpClient, setMainHttpClient } from '../network/http-client'
import {
  assistantAskIpc,
  call,
  FOREMAN,
  profile,
  runtime,
  store,
  WILLY
} from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import {
  assistant,
  CODER,
  ownerChat,
  recipient,
  scenario
} from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'
import { WILLY_ORDINARY_OPERATIONS } from './willy-ordinary-catalog'

vi.mock('../claude/agent-view/agent-view-service', () => ({
  getClaudeAgentViewService: () => ({ reconcile: async () => {} })
}))

it('does not turn a bare confirmation into a new authority-bearing request', () => {
  expect(isStandaloneWillyRequest([{ type: 'text', text: 'Yes, please go ahead.' }])).toBe(false)
  expect(isStandaloneWillyRequest([{ type: 'text', text: 'Set the branch prefix to none.' }])).toBe(
    true
  )
})

it.skipIf(process.platform !== 'win32')(
  'gives the next verified owner request a new provider context in the same tainted chat',
  async () => {
    const { rig, finishWillyTurn } = await scenario()
    try {
      const opened = await rig.workingSend()
      const before = activeProviderContext(rig.store.requireWritableRecord(WILLY)).head?.handle
        .nativeId
      expect(before).toBeTruthy()
      expect(await localCall('orchestration.check', { peek: true, unread: false })).toMatchObject({
        ok: true
      })
      expect(Number.isFinite(assistantChatTaintTime(WILLY))).toBe(true)
      await finishWillyTurn(opened)
      const request = await ownerChat(rig)
      const newer = rig.store.requireWritableRecord(WILLY)
      expect(newer.sessionId).toBe(WILLY)
      expect(activeProviderContext(newer).head?.handle.nativeId).not.toBe(before)
      expect((await rig.submission(opened))?.dispatchState).toBe('accepted')
      expect(await localCall('settings.update', { branchPrefix: 'none' })).toMatchObject({
        ok: true,
        result: { settings: { branchPrefix: 'none' } }
      })
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          request: createHash('sha256').update(request).digest('hex'),
          command: 'settings.update',
          result: 'succeeded'
        })
      )
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'does not give a programmatic main-renderer send owner authority',
  async () => {
    const { rig } = await scenario()
    try {
      await ownerChat(rig, true, false)
      expect(await localCall('settings.update', { branchPrefix: 'none' })).toMatchObject({
        ok: true,
        result: { heldForOwner: expect.any(Object) }
      })
      expect(readWillyAudit()).toHaveLength(0)
    } finally {
      await rig.dispose()
    }
  }
)

it('limits ordinary parity to commands with registered parameter contracts', () => {
  expect(
    Object.keys(WILLY_ORDINARY_OPERATIONS).filter(
      (method) => !Object.hasOwn(RPC_PARAMS_BY_METHOD, method)
    )
  ).toEqual([])
})

it.skipIf(process.platform !== 'win32')(
  'uses a verified local turn for settings and rejects a settings scope with changed values',
  async () => {
    const { rig, delivered } = await scenario()
    try {
      const direct = { branchPrefix: 'none' }
      expect(await localCall('settings.update', direct)).toMatchObject({
        ok: true,
        result: { heldForOwner: expect.any(Object) }
      })
      const before = readAsks().length
      const root = await ownerChat(rig)
      expect(await localCall('settings.update', direct)).toMatchObject({
        ok: true,
        result: { settings: { branchPrefix: 'none' } }
      })
      expect(profile.getSettings().branchPrefix).toBe('none')
      const digest = createHash('sha256')
        .update('["settings.update",{"branchPrefix":"custom","branchPrefixCustom":"fixture"}]')
        .digest('hex')
      const sent = await localCall('orchestration.send', {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Set the named branch label once',
        delegation: [{ action: 'business.effect', method: 'settings.update', digest }]
      })
      expect(sent).toMatchObject({ ok: true, result: { ownerGrantId: expect.any(String) } })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      const patch = { branchPrefixCustom: 'fixture', branchPrefix: 'custom' }
      expect(
        await localCall('settings.update', { ...patch, branchPrefixCustom: 'changed' }, FOREMAN)
      ).toMatchObject({ ok: false })
      expect(await localCall('settings.update', patch, FOREMAN)).toMatchObject({
        ok: true,
        result: { settings: { branchPrefix: 'custom', branchPrefixCustom: 'fixture' } }
      })
      expect(await localCall('settings.update', patch, FOREMAN)).toMatchObject({ ok: false })
      expect(readAsks()).toHaveLength(before)
      expect(readWillyAudit()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            actor: assistant.id,
            command: 'settings.update',
            result: 'succeeded',
            grantId: null
          }),
          expect.objectContaining({
            actor: recipient.id,
            command: 'settings.update',
            result: 'succeeded',
            request: createHash('sha256').update(root).digest('hex'),
            grantId: expect.any(String)
          })
        ])
      )
      expect(
        await localCall(
          'settings.update',
          { nativeChatPermissionMode: 'bypassPermissions' },
          FOREMAN
        )
      ).toMatchObject({ ok: false })
      const history = profile.getSettings().codexShareHistoryAcrossAccounts
      expect(
        await localCall('settings.update', { codexShareHistoryAcrossAccounts: history === false })
      ).toMatchObject({ ok: true, result: { heldForOwner: expect.any(Object) } })
      expect(profile.getSettings().codexShareHistoryAcrossAccounts).toBe(history)
      expect(
        await localCall(
          'orchestration.send',
          {
            from: formatOrcaSessionAddress(FOREMAN),
            to: 'bot:Willy',
            chat: WILLY,
            subject: 'Try to redelegate',
            type: 'handoff',
            delegation: [{ action: 'business.effect', method: 'settings.update', digest }]
          },
          FOREMAN
        )
      ).toMatchObject({ ok: false })
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'updates the real local repository row without accepting a hook trust change',
  async () => {
    const { rig } = await scenario()
    try {
      profile.addRepo({
        id: 'fixture-project',
        path: testState.dir,
        displayName: 'Original',
        badgeColor: '',
        addedAt: 1
      })
      await ownerChat(rig)
      const repo = 'id:fixture-project'
      const update = { displayName: 'Changed project' }
      const held = await localCall('repo.update', {
        repo,
        updates: { ...update, agentWorkspaceTrust: 'pre-trust' }
      })
      expect(held).toMatchObject({ ok: true, result: { heldForOwner: expect.any(Object) } })
      expect(profile.getRepos()[0]?.displayName).toBe('Original')
      expect(await localCall('repo.update', { repo, updates: update })).toMatchObject({
        ok: true,
        result: { repo: { id: 'fixture-project', displayName: 'Changed project' } }
      })
      expect(profile.getRepos()[0]?.displayName).toBe('Changed project')
      expect(readWillyAudit()).toEqual([
        expect.objectContaining({
          actor: assistant.id,
          command: 'repo.update',
          result: 'succeeded'
        })
      ])
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'rechecks a settings grant when the actual write resumes after revocation',
  async () => {
    const { rig, delivered } = await scenario()
    try {
      await ownerChat(rig)
      const digest = createHash('sha256')
        .update('["settings.update",{"branchPrefix":"none"}]')
        .digest('hex')
      const sent = await localCall('orchestration.send', {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Change only the branch prefix',
        delegation: [{ action: 'business.effect', method: 'settings.update', digest }]
      })
      expect(sent).toMatchObject({ ok: true, result: { ownerGrantId: expect.any(String) } })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      const entered = Promise.withResolvers<void>()
      const release = Promise.withResolvers<void>()
      const write = runtime.updateClientSettings.bind(runtime)
      vi.spyOn(runtime, 'updateClientSettings').mockImplementationOnce(async (params) => {
        entered.resolve()
        await release.promise
        return write(params)
      })
      const before = profile.getSettings().branchPrefix
      const effect = localCall('settings.update', { branchPrefix: 'none' }, FOREMAN)
      await Promise.race([
        entered.promise,
        effect.then((result) => {
          throw new Error(`Write did not reach the effect boundary: ${result.ok}`)
        })
      ])
      await assistantAskIpc()('willyDelegation', true, false)
      release.resolve()
      expect(await effect).toMatchObject({
        ok: false,
        error: { message: /authority_expired/ }
      })
      expect(profile.getSettings().branchPrefix).toBe(before)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: recipient.id,
          command: 'settings.update',
          result: 'failed'
        })
      )
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'audits a verified GitHub write and retires authority before another provider call',
  async () => {
    const { rig } = await scenario()
    const requests: string[] = []
    const providerResult = { link: 'https://github.example.test/r/fixture/issues/1#comment' }
    setMainHttpClient({
      fetch: async (url) => {
        requests.push(url)
        return Response.json(providerResult)
      },
      proxySession: () => null
    })
    try {
      vi.spyOn(runtime, 'addRepoIssueComment').mockImplementation(async () =>
        (
          await getMainHttpClient().fetch('https://github.example.test/provider', {
            method: 'POST'
          })
        ).json()
      )
      const input = { repo: 'id:fixture-01', number: 1, body: 'Synthetic request' }
      await ownerChat(rig)
      expect(await localCall('github.addIssueComment', input)).toMatchObject({
        ok: true,
        result: providerResult
      })
      expect(requests).toHaveLength(1)
      expect(readAsks()).toHaveLength(0)
      expect(await localCall('github.addIssueComment', { ...input, number: 2 })).toMatchObject({
        ok: true,
        result: { heldForOwner: expect.any(Object) }
      })
      expect(requests).toHaveLength(1)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: assistant.id,
          command: 'github.addIssueComment',
          result: 'succeeded'
        })
      )
      expect(JSON.stringify(readWillyAudit())).not.toContain('Synthetic request')
    } finally {
      setMainHttpClient(null)
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'uses the same authority for installed plugin switches without upgrading other callers',
  async () => {
    const { rig } = await scenario()
    try {
      const method = 'bots.fork.setBotClaudePlugin'
      const args = { botId: recipient.id, plugin: 'fixture@installed', on: false }
      expect(await localCall(method, args, FOREMAN)).toMatchObject({ ok: false })
      expect(await localCall(method, args, CODER)).toMatchObject({ ok: false })
      await ownerChat(rig)
      expect(
        await call(method, args, WILLY, {
          kind: 'paired-device',
          deviceId: 'fixture-peer',
          agent: true
        })
      ).toMatchObject({ ok: true, result: { heldForOwner: expect.any(Object) } })
      expect(readWillyAudit()).toHaveLength(0)
      expect(await localCall(method, args)).toMatchObject({ ok: true, result: { ok: true } })
      expect(readAsks()).toHaveLength(1)
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'restores a reconciliation notice from its audit row without duplicating delivery',
  async () => {
    const { rig } = await scenario()
    try {
      const db = runtime.getOrchestrationDb()
      vi.spyOn(runtime, 'getExistingOrchestrationDb').mockReturnValue(db)
      const flowId = randomUUID()
      store.write('assistant.ownerAction', randomUUID(), {
        at: Date.UTC(2030, 0, 1),
        request: 'a'.repeat(64),
        actor: assistant.id,
        actorKind: 'bot',
        command: 'bots.connect.start',
        result: 'succeeded',
        grantId: null,
        reconciliation: {
          flowId,
          provider: 'github',
          phase: 'finished',
          account: 'mismatch',
          credential: 'observed_persisted',
          noticeSessionId: WILLY
        }
      })
      await store.flush()
      const recover = assistantAskIpc()
      await recover('willyDelegation', true, undefined)
      await recover('willyDelegation', true, undefined)
      const mailbox = db.getAllMessages(formatOrcaSessionAddress(WILLY))
      expect(mailbox.filter((message) => message.body.includes(flowId))).toEqual([
        expect.objectContaining({ type: 'status', payload: null })
      ])
    } finally {
      await rig.dispose()
    }
  }
)
