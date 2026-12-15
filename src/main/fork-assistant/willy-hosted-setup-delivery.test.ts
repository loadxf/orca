import { randomBytes, randomUUID } from 'node:crypto'
import type * as osModule from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { composioUserOfBot } from '../../shared/composio/composio-apps'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import { sealConnectLogin } from '../../../cloud/packages/connector-contract/src/connect-login-seal'
import { botHomeFolder } from '../bots/bot-home'
import { readBotToolServers } from '../bots/bot-tools-file'
import { setBotToolSignInBrowser } from '../bots/tool-oauth/bot-tool-sign-in-browser-slot'
import { saveComposioKey } from '../composio/composio-key-store'
import { ConnectorCloud } from '../connector-cloud/connector-cloud'
import { fakeMachine } from '../connector-cloud/fake-connector-seam.test-fixture'
import { readWorkspaceLogin } from '../linear/accounts/linear-login-store'
import { setMainHttpClient } from '../network/http-client'
import { initOrcaProfilePaths } from '../orca-profiles/profile-storage-paths'
import { loadActiveForkStore } from '../fork-store/fork-store'
import { testState } from '../persistence/persistence-test-harness'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { BOT_CONNECT_METHODS } from '../runtime/rpc/methods/bots-connect'
import { providerReconciliationAudit } from '../runtime/rpc/methods/provider-reconciliation-audit'
import { recoverProviderNoticesOnStartup } from '../runtime/rpc/methods/provider-reconciliation-notices'
import { retireWillyOwnerInput } from './assistant-owner-input'
import {
  assistantAskIpc,
  FOREMAN,
  runtime,
  store,
  WILLY
} from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import { assistant, ownerChat, recipient, scenario } from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

vi.mock('node:os', async (original) => {
  const os = await original<typeof osModule>()
  const { mkdtempSync } = await import('node:fs')
  const { join } = await import('node:path')
  const isolated = mkdtempSync(join(os.tmpdir(), 'orca-hosted-enrollment-'))
  return { ...os, homedir: () => isolated }
})

const origin = 'https://connector.example.test'
const expiresAt = Date.parse('2040-01-01T00:00:00Z')

function bindCloud(fetchImpl: typeof globalThis.fetch, account = () => 'fixture-owner') {
  const cloud = new ConnectorCloud({
    userDataPath: testState.dir,
    origin,
    machine: fakeMachine(() => null),
    account,
    isFenced: () => false,
    fetchImpl,
    mintFor: () => async () => ({ ok: true, value: { connectorToken: randomUUID(), expiresAt } })
  })
  vi.spyOn(runtime, 'getConnectorCloud').mockReturnValue(cloud)
}

function bindBrowser() {
  const browser = Promise.withResolvers<string>()
  setBotToolSignInBrowser(async (url) => browser.resolve(url))
  return browser.promise
}

function syntheticStorage() {
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(`synthetic:${value}`),
    decryptString: (data) => data.toString().slice('synthetic:'.length),
    describeProtectionGap: () => null,
    describeSealing: () => ({ kind: 'os-keychain' })
  })
}

const connectorStart = z.object({
  ok: z.literal(true),
  value: z.strictObject({ tripId: z.uuid(), state: z.literal('waiting') })
})
const hostedStart = z.strictObject({ flowId: z.uuid(), state: z.literal('waiting') })

async function waitForSetup(tripId: string, state: string, session = WILLY) {
  await vi.waitFor(
    async () => {
      expect(await localCall('bots.connect.wait', { tripId }, session)).toMatchObject({
        ok: true,
        result: { flowId: tripId, state }
      })
    },
    { timeout: 5_000 }
  )
}

async function grant(action: string, args: Record<string, unknown>) {
  const sent = await localCall('orchestration.send', {
    from: formatOrcaSessionAddress(WILLY),
    to: 'bot:Foreman',
    chat: FOREMAN,
    type: 'handoff',
    subject: 'Enroll the scoped provider account',
    delegation: [{ action, args }]
  })
  expect(sent).toMatchObject({ ok: true })
  return z.object({ ownerGrantId: z.uuid() }).parse(sent.ok && sent.result).ownerGrantId
}

function reconciliationNotices() {
  return runtime
    .getOrchestrationDb()
    .getAllMessages(formatOrcaSessionAddress(WILLY))
    .filter((message) => message.subject === 'Review a provider enrollment')
}

afterEach(() => {
  setBotToolSignInBrowser(null)
  setMainHttpClient(null)
  _resetSecretStoreForTests()
})

it('recovers one redacted reconciliation notice after an unavailable mailbox', async () => {
  const unavailable = vi.spyOn(runtime, 'getExistingOrchestrationDb').mockReturnValue(null)
  const flowId = randomUUID()
  const result = vi.fn(
    async (..._entry: Parameters<Parameters<typeof providerReconciliationAudit>[4]>) =>
      store.flush()
  )
  const audit = providerReconciliationAudit(
    runtime,
    flowId,
    { provider: 'composio', intended: 'private-intended-account' },
    WILLY,
    result
  )
  audit.providerStarted()
  await audit.record('finished', 'succeeded', 'verified')
  expect(result.mock.calls).toEqual([
    ['succeeded', 'returned', expect.objectContaining({ account: 'unverified', flowId })]
  ])
  expect(reconciliationNotices()).toEqual([])
  unavailable.mockRestore()
  await loadActiveForkStore('assistant-owner-rpc-fixture')
  recoverProviderNoticesOnStartup(runtime)
  recoverProviderNoticesOnStartup(runtime)
  expect(reconciliationNotices()).toEqual([expect.objectContaining({ type: 'status' })])
  expect(reconciliationNotices()[0].body).not.toContain('private-intended-account')
})

describe.skipIf(process.platform !== 'win32')(
  'hosted setup from the verified local agent socket',
  () => {
    it.each([
      ['github', 'installed', 'connected'],
      ['linear', 'installed', 'connected'],
      ['slack', 'none', 'connected'],
      ['github', 'requested', 'provider_approval_required'],
      ['github', 'none', 'linked_without_install'],
      ['slack', 'none', 'revoked'],
      ['github', 'installed', 'delegated'],
      ['linear', 'installed', 'delegated'],
      ['slack', 'none', 'delegated'],
      ['github', 'installed', 'late']
    ] as const)(
      'returns only hosted provider status for %s/%s (%s)',
      async (source, install, wanted) => {
        const { rig, delivered } = await scenario()
        const delegated = wanted === 'delegated' || wanted === 'late'
        const session = delegated ? FOREMAN : WILLY
        const opened = bindBrowser()
        const start = Promise.withResolvers<{ loopbackPort: number; loopbackNonce: string }>()
        const login = {
          accessToken: randomUUID(),
          refreshToken: randomUUID(),
          expiresAt,
          clientId: 'fixture-public-client'
        }
        const providerProof = randomBytes(32).toString('base64url')
        const authorize = `${origin}/authorize/${source}?state=${randomUUID()}`
        const calls = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
          const url = new URL(String(input))
          expect(url.origin).toBe(origin)
          const body: unknown = JSON.parse(String(init?.body))
          if (url.pathname.endsWith('/connect/redeem')) {
            expect(body).toEqual({ v: 1, result: providerProof })
            return Response.json({
              identity: { userId: 'provider-user', name: 'Fixture', handle: 'fixture' },
              workspace: { id: 'linear-fixture', name: 'Fixture', urlKey: 'fixture' },
              install
            })
          }
          expect(url.pathname.endsWith('/connect')).toBe(true)
          const request = z
            .object({
              loopbackPort: z.number(),
              loopbackNonce: z.string(),
              loginKey: z.string().optional(),
              addAccess: z.object({ workspace: z.string().optional() }).optional()
            })
            .parse(body)
          if (source === 'github') {
            expect(request.addAccess).toEqual(delegated ? { workspace: 'NamedOrg' } : {})
          }
          start.resolve(request)
          loginKey = request.loginKey
          return Response.json({ authorizeUrl: authorize })
        })
        let loginKey: string | undefined
        bindCloud(async (input, init) => {
          const response = await calls(input, init)
          if (source !== 'linear' || !String(input).endsWith('/redeem') || !loginKey) {
            return response
          }
          const value = await response.json()
          return Response.json({ ...value, sealedLogin: sealConnectLogin(loginKey, login) })
        })
        try {
          syntheticStorage()
          await ownerChat(rig)
          const args = {
            ownerBrowser: true,
            source,
            switchAccount: false,
            ...(source === 'github'
              ? { addAccess: delegated ? { workspace: 'NamedOrg' } : {} }
              : {}),
            ...(delegated ? { intendedAccount: 'nominated-provider-account' } : {})
          }
          let grantId: string | undefined
          if (delegated) {
            expect(await localCall('bots.connect.start', args, FOREMAN)).toMatchObject({
              ok: false
            })
            grantId = await grant('bots.connect.start', args)
            await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
            expect(
              await localCall(
                'bots.connect.start',
                { ...args, intendedAccount: 'changed' },
                FOREMAN
              )
            ).toMatchObject({ ok: false })
            expect(calls).not.toHaveBeenCalled()
          }
          const reply = await localCall('bots.connect.start', args, session)
          const { tripId } = connectorStart.parse(reply.ok && reply.result).value
          expect(await opened).toBe(authorize)
          expect(await localCall('bots.connect.wait', { tripId }, session)).toMatchObject({
            ok: true,
            result: { state: 'waiting' }
          })
          expect(
            await localCall('bots.connect.wait', { tripId }, delegated ? WILLY : FOREMAN)
          ).toMatchObject({
            ok: false
          })
          const paired = new RpcDispatcher({ runtime, methods: BOT_CONNECT_METHODS })
          expect(
            await paired.dispatch(
              {
                id: randomUUID(),
                authToken: 'fixture',
                method: 'bots.connect.start',
                params: args
              },
              {
                caller: { kind: 'paired-device', deviceId: 'fixture-device', agent: true },
                pairedDeviceId: 'fixture-device',
                clientKind: 'mobile'
              }
            )
          ).toMatchObject({ ok: false })
          expect(
            await paired.dispatch(
              {
                id: randomUUID(),
                authToken: 'fixture',
                method: 'bots.connect.wait',
                params: { tripId }
              },
              {
                caller: { kind: 'paired-device', deviceId: 'fixture-device', agent: true },
                pairedDeviceId: 'fixture-device',
                clientKind: 'mobile'
              }
            )
          ).toMatchObject({ ok: false })
          expect(await localCall('bots.connect.start', args, session)).toMatchObject({ ok: false })
          if (wanted === 'revoked') {
            expect(
              await localCall('orchestration.check', { peek: true, unread: false })
            ).toMatchObject({ ok: true })
          }
          if (wanted === 'late') {
            await assistantAskIpc()('willyDelegation', true, grantId)
            await waitForSetup(tripId, 'expired', session)
          }
          const { loopbackPort, loopbackNonce } = await start.promise
          const callback = `http://127.0.0.1:${loopbackPort}/connector/done?r=${providerProof}`
          const stray = await fetch(`${callback}&n=${randomUUID()}`)
          await stray.text()
          expect(calls).toHaveBeenCalledTimes(1)
          const returned = await fetch(`${callback}&n=${loopbackNonce}`)
          await returned.text()
          await waitForSetup(
            tripId,
            wanted === 'revoked'
              ? 'failed'
              : wanted === 'late'
                ? 'expired'
                : delegated
                  ? 'connected'
                  : wanted,
            session
          )
          expect(calls).toHaveBeenCalledTimes(wanted === 'revoked' || wanted === 'late' ? 1 : 2)
          if (source === 'linear') {
            expect(await readWorkspaceLogin('linear-fixture')).toEqual(login)
          }
          expect(readAsks()).toHaveLength(0)
          if (delegated) {
            await vi.waitFor(() => {
              expect(readWillyAudit()).toContainEqual(
                expect.objectContaining({
                  actor: recipient.id,
                  grantId,
                  request: expect.any(String),
                  reconciliation: expect.objectContaining(
                    wanted === 'late'
                      ? { phase: 'late_return', account: 'unverified', credential: 'unknown' }
                      : {
                          phase: 'finished',
                          account: 'mismatch',
                          actual: 'provider-user',
                          credential: 'observed_persisted'
                        }
                  )
                })
              )
              expect(reconciliationNotices()).toHaveLength(1)
              expect(reconciliationNotices()[0].type).toBe('status')
            })
            const notice = reconciliationNotices()[0]
            expect(notice.payload).toBeNull()
            expect(() =>
              runtime.getOrchestrationDb().insertMessage({
                from: notice.from_handle,
                to: notice.to_handle,
                subject: notice.subject,
                body: notice.body,
                type: 'status'
              })
            ).toThrow('Provider reconciliation mail is written by Orca.')
            retireWillyOwnerInput(rig.store, WILLY)
            expect(
              await localCall('orchestration.check', { peek: true, unread: false })
            ).toMatchObject({
              ok: true
            })
            expect(
              await localCall('orchestration.send', {
                from: formatOrcaSessionAddress(WILLY),
                to: 'bot:Foreman',
                chat: FOREMAN,
                type: 'handoff',
                subject: 'A reconciliation notice cannot authorize a new grant',
                delegation: [{ action: 'bots.connect.start', args }]
              })
            ).toMatchObject({ ok: false })
          }
          const audit = JSON.stringify(readWillyAudit())
          expect(audit).toContain(assistant.id)
          expect(audit).not.toContain(providerProof)
          expect(audit).not.toContain(login.refreshToken)
          expect(JSON.stringify(reply)).not.toContain(authorize)
        } finally {
          await rig.dispose()
        }
      }
    )

    it.each(['connected', 'declined', 'delegated', 'revoked'] as const)(
      'commits Slack setup only after real approval (%s)',
      async (outcome) => {
        const { rig, delivered } = await scenario()
        const delegated = outcome === 'delegated' || outcome === 'revoked'
        const session = delegated ? FOREMAN : WILLY
        const opened = bindBrowser()
        const teamId = 'TFIXTURE'
        const appId = 'AFIXTURE'
        let installed = false
        let declined = false
        let started = false
        const calls = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
          const url = new URL(String(input))
          expect(url.origin).toBe(origin)
          if (url.pathname.endsWith('/apps')) {
            expect(JSON.parse(String(init?.body))).toEqual({ v: 1, teamId })
            started = true
            return Response.json({
              appId,
              authorizeUrl: 'https://slack.com/oauth/v2/authorize?state=fixture'
            })
          }
          expect(url.searchParams.get('team')).toBe(teamId)
          return Response.json(
            installed
              ? { state: 'installed', teamId, appId, botUserId: 'UBOT', installerUserId: 'UOWNER' }
              : started
                ? {
                    state: 'created',
                    teamId,
                    appId,
                    ...(declined ? { oauthFailure: 'other_user' } : {})
                  }
                : { state: 'not_created' }
          )
        })
        bindCloud(calls)
        try {
          const update = vi.spyOn(runtime.bots, 'update')
          await ownerChat(rig)
          const args = {
            botId: assistant.id,
            teamId,
            ownerBrowser: true,
            ...(delegated ? { intendedAccount: 'UOWNER' } : {})
          }
          let grantId: string | undefined
          if (delegated) {
            grantId = await grant('bots.slack.setUpApp', args)
          } else {
            expect(
              await localCall('orchestration.send', {
                from: formatOrcaSessionAddress(WILLY),
                to: 'bot:Foreman',
                chat: FOREMAN,
                type: 'handoff',
                subject: 'Only adopt an installed existing app',
                delegation: [
                  {
                    action: 'bots.slack.adoptApp',
                    args: {
                      botId: assistant.id,
                      teamId,
                      enrollment: { account: 'fixture-owner', appId }
                    }
                  }
                ]
              })
            ).toMatchObject({ ok: true })
          }
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
          const other = delegated ? { ...args, teamId: 'TOTHER' } : args
          expect(await localCall('bots.slack.setUpApp', other, FOREMAN)).toMatchObject({
            ok: false
          })
          expect(calls).not.toHaveBeenCalled()
          const reply = await localCall('bots.slack.setUpApp', args, session)
          const { flowId } = hostedStart.parse(reply.ok && reply.result)
          expect(await opened).toBe('https://slack.com/oauth/v2/authorize?state=fixture')
          expect(update).not.toHaveBeenCalled()
          if (outcome === 'revoked') {
            await assistantAskIpc()('willyDelegation', true, grantId)
            await waitForSetup(flowId, 'expired', session)
          }
          installed = outcome !== 'declined'
          declined = !installed
          await waitForSetup(
            flowId,
            outcome === 'revoked' ? 'expired' : installed ? 'connected' : 'declined',
            session
          )
          expect(update).toHaveBeenCalledTimes(installed && outcome !== 'revoked' ? 1 : 0)
          if (outcome === 'connected') {
            expect(
              await localCall(
                'bots.slack.adoptApp',
                {
                  botId: assistant.id,
                  teamId,
                  enrollment: { account: 'fixture-owner', appId }
                },
                FOREMAN
              )
            ).toMatchObject({ ok: true, result: { ok: true } })
            expect(update).toHaveBeenCalledTimes(2)
          }
          expect(readAsks()).toHaveLength(0)
          await vi.waitFor(
            () =>
              expect(readWillyAudit()).toContainEqual(
                expect.objectContaining({
                  command: 'bots.slack.setUpApp',
                  actor: delegated ? recipient.id : assistant.id,
                  ...(delegated ? { grantId } : {}),
                  result: installed && outcome !== 'revoked' ? 'succeeded' : 'failed',
                  providerOutcome:
                    outcome === 'revoked' ? 'expired' : installed ? 'verified' : 'denied',
                  reconciliation: expect.objectContaining(
                    installed
                      ? {
                          ...(outcome === 'revoked' ? { phase: 'late_return' } : {}),
                          actual: 'UOWNER',
                          credential: 'observed_persisted'
                        }
                      : { phase: 'finished' }
                  )
                })
              ),
            { timeout: 5_000 }
          )
        } finally {
          await rig.dispose()
        }
      }
    )

    it.each([
      ['connect', 'connected'],
      ['startSetup', 'connected'],
      ['setup', 'connected'],
      ['connect', 'mismatch'],
      ['connect', 'relay-reconnect']
    ] as const)('checks the genuine Composio result via %s (%s)', async (route, outcome) => {
      const { rig, delivered } = await scenario()
      const opened = bindBrowser()
      const bot = {
        ...recipient,
        folder: `fixture-${randomUUID()}`,
        agent: 'antigravity' as const
      }
      vi.mocked(runtime.bots.list).mockReturnValue([assistant, bot])
      syntheticStorage()
      initOrcaProfilePaths()
      await saveComposioKey(randomUUID())
      const userId = composioUserOfBot(bot.id)
      const mcpUrl = 'https://backend.composio.dev/tool_router/fixture-session/mcp'
      const authorize = `https://connect.composio.dev/fixture?state=${randomUUID()}`
      let active = false
      const account = () => ({
        id: 'fixture-account',
        user_id: active && outcome === 'mismatch' ? 'other-user' : userId,
        toolkit: { slug: 'github' },
        status: active ? 'ACTIVE' : 'INITIATED'
      })
      const fetch = vi.fn(async (address: string, init?: RequestInit) => {
        const url = new URL(address)
        expect(url.origin).toBe('https://backend.composio.dev')
        if (url.pathname.endsWith('/connected_accounts/fixture-account')) {
          return Response.json(account())
        }
        if (url.pathname.endsWith('/connected_accounts')) {
          expect(url.searchParams.get('user_ids')).toBe(userId)
          return Response.json({ items: active ? [account()] : [] })
        }
        if (url.pathname.endsWith('/tool_router/session')) {
          expect(JSON.parse(String(init?.body))).toMatchObject({
            user_id: userId,
            manage_connections: { enable: false }
          })
          return Response.json({ session_id: 'fixture-session', mcp: { url: mcpUrl } })
        }
        if (url.pathname.endsWith('/fixture-session/link')) {
          expect(JSON.parse(String(init?.body))).toEqual({ toolkit: 'github' })
          return Response.json({
            redirect_url: authorize,
            connected_account_id: 'fixture-account'
          })
        }
        throw new Error('Unrecognized Composio request.')
      })
      setMainHttpClient({ fetch, proxySession: () => null })
      try {
        await ownerChat(rig)
        const args =
          route === 'startSetup'
            ? {
                botId: bot.id,
                from: 'tools',
                app: { slug: 'github', name: 'GitHub' },
                ownerBrowser: true
              }
            : { botId: bot.id, app: 'github', ownerBrowser: true }
        const reply = await localCall(`bots.composio.${route}`, args)
        const { flowId } = hostedStart.parse(reply.ok && reply.result)
        expect(await opened).toBe(authorize)
        expect(await readBotToolServers(botHomeFolder(bot))).toEqual([])
        active = true
        await waitForSetup(flowId, outcome === 'mismatch' ? 'failed' : 'connected')
        const tools = await readBotToolServers(botHomeFolder(bot))
        if (outcome === 'mismatch') {
          expect(tools).toEqual([])
        } else {
          expect(tools).toContainEqual(
            expect.objectContaining({ url: mcpUrl, credential: expect.any(String) })
          )
        }
        if (outcome === 'relay-reconnect') {
          const reconnect = bindBrowser()
          const scope = { ...args, intendedAccount: 'nominated-upstream' }
          const grantId = await grant('bots.composio.connect', scope)
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
          expect(
            await localCall('bots.composio.connect', { ...scope, app: 'linear' }, FOREMAN)
          ).toMatchObject({ ok: false })
          const result = await localCall('bots.composio.connect', scope, FOREMAN)
          const { flowId: relayId } = hostedStart.parse(result.ok && result.result)
          await reconnect
          await waitForSetup(relayId, 'connected', FOREMAN)
          expect(await readBotToolServers(botHomeFolder(bot))).toEqual(tools)
          expect(
            fetch.mock.calls.filter(([url]) => url.endsWith('/tool_router/session'))
          ).toHaveLength(1)
          expect(readWillyAudit()).toContainEqual(
            expect.objectContaining({
              grantId,
              reconciliation: expect.objectContaining({
                flowId: relayId,
                provider: 'composio',
                account: 'unverified',
                connectionId: 'fixture-account',
                credential: 'observed_persisted'
              })
            })
          )
          expect(reconciliationNotices()).toHaveLength(2)
        }
        expect(JSON.stringify(reply)).not.toContain(authorize)
        expect(JSON.stringify(readWillyAudit())).not.toContain(authorize)
        expect(readAsks()).toHaveLength(0)
      } finally {
        await rig.dispose()
      }
    })
  }
)
