import { randomUUID } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { setSecretStore } from '../../shared/secure-storage/secret-store'
import { setBotToolSignInBrowser } from '../bots/tool-oauth/bot-tool-sign-in-browser-slot'
import { ConnectorCloud } from '../connector-cloud/connector-cloud'
import { fakeMachine } from '../connector-cloud/fake-connector-seam.test-fixture'
import { ensureActiveOrcaProfile } from '../orca-profiles/profile-index-store'
import { OrcaAccountService } from '../orca-profiles/orca-account-service'
import { installOrcaServerSignIn, OrcaServerSignIn } from '../orca-profiles/orca-server-sign-in'
import { testState } from '../persistence/persistence-test-harness'
import { applyPluginConsent } from '../plugins/activation/plugin-enablement'
import { pluginCliApprovalRequest } from '../plugins/cli/plugin-cli-approval'
import { installPluginFromLocalPath } from '../plugins/installation/plugin-install'
import { PluginService } from '../plugins/plugin-service'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { ORCA_ACCOUNT_METHODS } from '../runtime/rpc/methods/orca-account'
import { setPluginServiceForRpc } from '../runtime/rpc/methods/plugins/plugin-rpc-slots'
import { FOREMAN, profile, runtime, WILLY } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import { assistant, ownerChat, recipient, scenario } from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const fixtureExpiry = Date.parse('2040-01-01T00:00:00Z')

afterEach(() => {
  installOrcaServerSignIn(null)
  setBotToolSignInBrowser(null)
  setPluginServiceForRpc(null)
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe.skipIf(process.platform !== 'win32')('verified existing enrollment handlers', () => {
  it.each([
    ['direct', 'match'],
    ['grant', 'match'],
    ['direct', 'mismatch']
  ] as const)(
    'guards the real Orca session commit with the named profile and user (%s, %s)',
    async (variant, outcome) => {
      const { rig, delivered } = await scenario()
      try {
        const root = await mkdtemp(join(tmpdir(), 'orca-enrollment-profile-'))
        const { profile: active } = ensureActiveOrcaProfile(root)
        const origin = 'https://auth.example.test'
        vi.stubEnv('ORCA_CLOUD_API_URL', origin)
        vi.stubEnv('ORCA_CLOUD_CLIENT_ID', 'fixture-desktop')
        setSecretStore({
          isEncryptionAvailable: () => true,
          encryptString: (value) => Buffer.from(`fixture:${value}`, 'utf8'),
          decryptString: (cipher) => cipher.toString().slice('fixture:'.length),
          describeProtectionGap: () => null,
          describeSealing: () => ({ kind: 'os-keychain' })
        })
        const returnApproval = Promise.withResolvers<void>()
        const opened = Promise.withResolvers<void>()
        setBotToolSignInBrowser(async (address) => {
          expect(address).toBe(`${origin}/device`)
          opened.resolve()
        })
        const userId = 'fixture-expected-user'
        const tokens = { accessToken: randomUUID(), refreshToken: randomUUID() }
        const network = vi.fn(async (url: URL | string) => {
          if (String(url) === `${origin}/v1/desktop/auth/session`) {
            return Response.json({
              ...tokens,
              expiresAt: fixtureExpiry,
              cloud: {
                userId: outcome === 'match' ? userId : 'fixture-other-user',
                cloudProfileId: 'fixture-cloud-profile',
                email: 'fixture@example.test'
              },
              capabilities: { flags: {}, refreshedAt: 1 }
            })
          }
          if (String(url) === `${origin}/v1/desktop/auth/logout`) {
            return Response.json({})
          }
          throw new Error('Unexpected external request from isolated Orca enrollment.')
        })
        vi.stubGlobal('fetch', network)
        const account = new OrcaAccountService({
          userDataPath: () => root,
          openBrowser: async () => {
            throw new Error('Use the enrollment browser.')
          }
        })
        installOrcaServerSignIn(
          new OrcaServerSignIn({
            account,
            probe: async () => true,
            showVerificationCode: () => true,
            startRequest: async () => ({
              requestId: randomUUID(),
              claimToken: randomUUID(),
              userCode: 'N33D-C0DE',
              verificationUrl: `${origin}/device`,
              intervalSeconds: 1,
              expiresInSeconds: 30
            }),
            closeRequest: async () => {},
            approval: {
              sleep: async () => returnApproval.promise,
              poll: async () => ({
                status: 'approved',
                code: randomUUID(),
                redirectUri: `${origin}/return`
              })
            }
          })
        )
        await ownerChat(rig)
        const params = {
          approveInBrowser: true,
          enrollment: {
            profileId: active.id,
            userId,
            origin,
            clientId: 'fixture-desktop',
            serverClientId: 'orca-server',
            scopes: ['openid', 'profile', 'email', 'offline_access']
          }
        }
        const session = variant === 'grant' ? FOREMAN : WILLY
        expect(await localCall('orcaAccount.signIn.start', params, FOREMAN)).toMatchObject({
          ok: false
        })
        if (variant === 'grant') {
          expect(
            await localCall('orchestration.send', {
              from: formatOrcaSessionAddress(WILLY),
              to: 'bot:Foreman',
              chat: FOREMAN,
              type: 'handoff',
              subject: 'Enroll the named account in the active fixture profile',
              delegation: [{ action: 'orcaAccount.signIn.start', args: params }]
            })
          ).toMatchObject({ ok: true })
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        }
        const paired = new RpcDispatcher({ runtime, methods: ORCA_ACCOUNT_METHODS })
        expect(
          await paired.dispatch(
            { id: randomUUID(), authToken: 'fixture', method: 'orcaAccount.signIn.start', params },
            {
              caller: { kind: 'paired-device', deviceId: 'fixture-device', agent: true },
              pairedDeviceId: 'fixture-device',
              clientKind: 'mobile'
            }
          )
        ).toMatchObject({ ok: false })
        const started = await localCall('orcaAccount.signIn.start', params, session)
        expect(started).toMatchObject({ ok: true, result: { hostBrowser: true } })
        const { flowId } = z.object({ flowId: z.uuid() }).parse(started.ok && started.result)
        await opened.promise
        await vi.waitFor(async () => {
          expect(await localCall('orcaAccount.signIn.wait', { flowId }, session)).toMatchObject({
            ok: true,
            result: { phase: 'waiting' }
          })
        })
        expect(account.getAuthStatus().cloud).toBeUndefined()
        expect(network).not.toHaveBeenCalled()
        expect(
          await localCall(
            'orcaAccount.signIn.wait',
            { flowId },
            session === FOREMAN ? WILLY : FOREMAN
          )
        ).toMatchObject({
          ok: false
        })
        expect(
          await localCall(
            'orcaAccount.signIn.complete',
            {
              flowId,
              code: randomUUID(),
              state: randomUUID(),
              redirectUri: `${origin}/return`
            },
            session
          )
        ).toMatchObject({ ok: false })
        returnApproval.resolve()
        const phase = outcome === 'match' ? 'signedIn' : 'failed'
        await vi.waitFor(async () => {
          expect(await localCall('orcaAccount.signIn.wait', { flowId }, session)).toMatchObject({
            ok: true,
            result: { phase }
          })
        })
        expect(account.getAuthStatus().cloud?.userId).toBe(outcome === 'match' ? userId : undefined)
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: variant === 'grant' ? recipient.id : assistant.id,
            command: 'orcaAccount.signIn.start',
            grantId: variant === 'grant' ? expect.any(String) : null,
            result: outcome === 'match' ? 'succeeded' : 'failed'
          })
        )
        expect(JSON.stringify(readWillyAudit())).not.toContain(tokens.refreshToken)
      } finally {
        await rig.dispose()
      }
    }
  )

  it.each(['direct', 'grant'] as const)(
    'commits installed plugin consent only for the named immutable fingerprint (%s)',
    async (variant) => {
      const { rig, delivered } = await scenario()
      const source = await mkdtemp(join(tmpdir(), 'orca-consent-source-'))
      const data = await mkdtemp(join(tmpdir(), 'orca-consent-data-'))
      await writeFile(
        join(source, 'orca-plugin.json'),
        JSON.stringify({
          manifestVersion: 1,
          id: 'fixture',
          publisher: 'samples',
          name: 'Fixture',
          version: '1.0.0',
          engines: { orca: '>=1.0.0' },
          pluginApi: 1,
          contributes: { panels: [{ id: 'fixture', title: 'Fixture', entry: 'index.html' }] },
          capabilities: []
        })
      )
      await writeFile(join(source, 'index.html'), '<h1>Fixture</h1>')
      const installed = await installPluginFromLocalPath({
        pluginsDir: join(data, 'plugins'),
        sourcePath: source,
        hostVersion: '9.0.0'
      })
      if (!installed.ok) {
        throw new Error(installed.error)
      }
      const service = new PluginService({
        userDataPath: data,
        hostVersion: '9.0.0',
        isPluginSystemEnabled: () => true,
        workerFactory: () => {
          throw new Error('The declarative fixture must not start a worker.')
        },
        getDevPluginPaths: () => [],
        getPluginConsents: () => profile.getSettings().pluginConsents ?? {},
        getDisabledPlugins: () => profile.getSettings().disabledPlugins ?? []
      })
      try {
        await service.refresh()
        const key = installed.pluginKey
        const plugin = service.findValidPlugin(key)
        if (!plugin) {
          throw new Error('The isolated test plugin did not load.')
        }
        const params = {
          pluginKey: key,
          decision: 'approve',
          approvalFingerprint: pluginCliApprovalRequest(plugin, 'enable').approvalFingerprint
        }
        setPluginServiceForRpc(service, {
          applyConsent: (request) =>
            applyPluginConsent({ store: profile, pluginService: service, ...request }),
          applyEnablement: vi.fn()
        })
        await ownerChat(rig)
        const session = variant === 'grant' ? FOREMAN : WILLY
        if (variant === 'grant') {
          expect(
            await localCall('orchestration.send', {
              from: formatOrcaSessionAddress(WILLY),
              to: 'bot:Foreman',
              chat: FOREMAN,
              type: 'handoff',
              subject: 'Approve one fixture permission manifest',
              delegation: [{ action: 'plugins.consent', args: params }]
            })
          ).toMatchObject({ ok: true })
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        } else {
          expect(
            await localCall('plugins.consent', { ...params, approvalFingerprint: 'different' })
          ).toMatchObject({ ok: false })
        }
        expect(profile.getSettings().pluginConsents?.[key]).toBeUndefined()
        expect(await localCall('plugins.consent', params, session)).toMatchObject({
          ok: true,
          result: { state: 'approved' }
        })
        expect(profile.getSettings().pluginConsents?.[key]).toBe(plugin.consentFingerprint)
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: variant === 'grant' ? recipient.id : assistant.id,
            grantId: variant === 'grant' ? expect.any(String) : null,
            command: 'plugins.consent',
            result: 'succeeded'
          })
        )
      } finally {
        await service.dispose()
        await rig.dispose()
      }
    }
  )

  it.each([
    ['direct', false],
    ['direct', true],
    ['grant', true]
  ] as const)(
    'records the exact Slack app only after the cloud confirms provider installation (%s, %s)',
    async (variant, installed) => {
      const { rig, delivered } = await scenario()
      try {
        const account = 'fixture-slack-owner'
        const teamId = 'TFIXTURE'
        const appId = 'AFIXTURE'
        const origin = 'https://connector.example.test'
        const cloud = new ConnectorCloud({
          userDataPath: testState.dir,
          origin,
          machine: fakeMachine(() => null),
          account: () => account,
          isFenced: () => false,
          mintFor: () => async () => ({
            ok: true,
            value: { connectorToken: randomUUID(), expiresAt: fixtureExpiry }
          }),
          fetchImpl: async (url, init) => {
            const endpoint = new URL(String(url))
            expect(endpoint.origin).toBe(origin)
            expect(endpoint.pathname.endsWith('/slack')).toBe(true)
            expect(init?.method).toBe('GET')
            return Response.json(
              installed
                ? {
                    state: 'installed',
                    teamId,
                    appId,
                    botUserId: 'UFIXTURE',
                    installerUserId: 'UOWNER'
                  }
                : { state: 'created', teamId, appId }
            )
          }
        })
        vi.spyOn(runtime, 'getConnectorCloud').mockReturnValue(cloud)
        const update = vi.spyOn(runtime.bots, 'update')
        await ownerChat(rig)
        const args = { botId: assistant.id, teamId, enrollment: { account, appId } }
        const session = variant === 'grant' ? FOREMAN : WILLY
        if (variant === 'grant') {
          expect(
            await localCall('orchestration.send', {
              from: formatOrcaSessionAddress(WILLY),
              to: 'bot:Foreman',
              chat: FOREMAN,
              type: 'handoff',
              subject: 'Adopt one installed Slack app',
              delegation: [{ action: 'bots.slack.adoptApp', args }]
            })
          ).toMatchObject({ ok: true })
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
          expect(
            await localCall(
              'bots.slack.adoptApp',
              { ...args, enrollment: { account, appId: 'AOTHER' } },
              session
            )
          ).toMatchObject({ ok: false })
        }
        expect(await localCall('bots.slack.adoptApp', args, session)).toMatchObject({
          ok: true,
          result: { ok: installed }
        })
        expect(update).toHaveBeenCalledTimes(installed ? 1 : 0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: variant === 'grant' ? recipient.id : assistant.id,
            command: 'bots.slack.adoptApp',
            grantId: variant === 'grant' ? expect.any(String) : null,
            result: installed ? 'succeeded' : 'failed'
          })
        )
        expect(readAsks()).toHaveLength(0)
      } finally {
        await rig.dispose()
      }
    }
  )
})
