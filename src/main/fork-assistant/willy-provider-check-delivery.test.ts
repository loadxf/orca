import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import type * as osModule from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { botToolRelay } from '../bots/tool-relay/bot-tool-relay'
import { GoogleConnect, installGoogleConnect } from '../google/google-connect'
import { readGoogleAccount, saveGoogleAccount } from '../google/google-credential-store'
import { deferred } from '../runtime/rpc/methods/orchestration/worker/release/worker-release.test-fixture'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { GOOGLE_SIGN_IN_METHODS } from '../runtime/rpc/methods/google-sign-in-methods'
import { FOREMAN, WILLY, runtime } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import { assistant, ownerChat, scenario } from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const paths = vi.hoisted(() => ({ home: '' }))
vi.mock('node:os', async (original) => {
  const os = await original<typeof osModule>()
  const { mkdtempSync } = await import('node:fs')
  const { join } = await import('node:path')
  paths.home = mkdtempSync(join(os.tmpdir(), 'orca-provider-check-setup-'))
  return { ...os, homedir: () => paths.home }
})

const account = 'pinned@example.test'
const Status = z.object({
  flowId: z.string(),
  revision: z.number(),
  phase: z.string(),
  providerCheck: z.literal(true)
})

async function provider(returnedAccount = account) {
  paths.home = await mkdtemp(join(tmpdir(), 'orca-provider-check-'))
  await saveGoogleAccount({
    email: account,
    sub: 'fixture-provider-subject',
    client: { clientId: 'fixture-app', clientSecret: 'fixture-client-secret' },
    refreshToken: 'old-fixture-refresh',
    accessToken: null,
    expiresAt: 0,
    grantedScopes: ['openid', 'email'],
    status: 'reconnect',
    services: [],
    connectedAt: 1
  })
  const browser = deferred<URL>()
  const exchanged = vi.fn()
  installGoogleConnect(
    new GoogleConnect({
      client: () => null,
      openBrowser: async (url) => browser.resolve(new URL(url)),
      http: async (url) => {
        if (String(url) !== 'https://oauth2.googleapis.com/token') {
          throw new Error('Unexpected fixture provider request')
        }
        exchanged()
        const claims = Buffer.from(
          JSON.stringify({ email: returnedAccount, sub: 'fixture-provider-subject' })
        ).toString('base64url')
        return Response.json({
          access_token: 'new-fixture-access',
          refresh_token: 'new-fixture-refresh',
          expires_in: 3600,
          scope: 'openid email',
          id_token: `e30.${claims}.synthetic`
        })
      }
    })
  )
  return { browser, exchanged }
}

async function providerCallback(url: URL, outcome: 'success' | 'denied') {
  const redirect = url.searchParams.get('redirect_uri')
  if (!redirect) {
    throw new Error('The provider did not open a loopback callback.')
  }
  const target = new URL(redirect)
  expect(target.hostname).toBe('127.0.0.1')
  target.searchParams.set('state', url.searchParams.get('state') ?? '')
  target.searchParams.set(
    outcome === 'denied' ? 'error' : 'code',
    outcome === 'denied' ? 'access_denied' : 'fixture-code'
  )
  const returned = await fetch(target, { redirect: 'error' })
  await returned.text()
}

afterEach(() => {
  installGoogleConnect(null)
  botToolRelay.close()
})

describe.skipIf(process.platform !== 'win32')(
  'provider verification without a separate Orca approval',
  () => {
    it.each(['success', 'denied', 'wrong-account'] as const)(
      'reports a pending Google check and completes only from the provider callback (%s)',
      async (outcome) => {
        const fake = await provider(outcome === 'wrong-account' ? 'another@example.test' : account)
        const { rig } = await scenario()
        try {
          vi.mocked(runtime.bots.list).mockReturnValue(
            runtime.bots
              .list()
              .map((bot) =>
                bot.id === assistant.id ? { ...bot, google: true, googleAccounts: [account] } : bot
              )
          )
          const { token } = await botToolRelay.grant(assistant.id, {})
          await ownerChat(rig)
          const started = await localCall('google.signIn.start', { account, botToken: token })
          expect(started, JSON.stringify(started)).toMatchObject({
            ok: true,
            result: { providerCheck: true }
          })
          if (!started.ok) {
            throw new Error('The provider check did not start.')
          }
          const startStatus = Status.parse(started.result)
          const url = await fake.browser.promise
          expect(url.searchParams.get('scope')).toBe('openid email')
          expect(url.searchParams.get('include_granted_scopes')).toBe('false')
          const waiting = await localCall('google.signIn.wait', {
            flowId: startStatus.flowId,
            afterRevision: startStatus.revision
          })
          expect(waiting).toMatchObject({
            ok: true,
            result: { phase: 'waiting', providerCheck: true }
          })
          expect(JSON.stringify(waiting)).not.toContain('authorizeUrl')
          expect(JSON.stringify(waiting)).not.toContain(url.searchParams.get('state'))
          expect(
            await localCall('google.signIn.wait', { flowId: startStatus.flowId }, FOREMAN)
          ).toMatchObject({ ok: false })
          expect(
            await localCall('google.finishSignIn', {
              flowId: startStatus.flowId,
              address: 'http://127.0.0.1/forged'
            })
          ).toMatchObject({ ok: false })
          const remote = new RpcDispatcher({ runtime, methods: GOOGLE_SIGN_IN_METHODS })
          for (const agent of [undefined, true] as const) {
            expect(
              await remote.dispatch(
                {
                  id: `fixture-remote-${String(agent)}`,
                  authToken: 'fixture',
                  method: 'google.signIn.wait',
                  params: { flowId: startStatus.flowId, callerSessionId: WILLY }
                },
                {
                  caller: { kind: 'paired-device', deviceId: 'fixture-device', agent },
                  pairedDeviceId: 'fixture-device',
                  clientKind: 'mobile'
                }
              )
            ).toMatchObject({ ok: false })
          }
          expect(fake.exchanged).not.toHaveBeenCalled()
          expect(readAsks()).toHaveLength(0)
          expect(readWillyAudit()).toContainEqual(
            expect.objectContaining({
              command: 'google.signIn.start',
              actor: assistant.id,
              result: 'pending'
            })
          )
          await providerCallback(url, outcome === 'denied' ? 'denied' : 'success')
          await vi.waitFor(
            async () => {
              const status = await localCall('google.signIn.wait', { flowId: startStatus.flowId })
              expect(status).toMatchObject({
                ok: true,
                result: { phase: outcome === 'success' ? 'signedIn' : 'failed' }
              })
            },
            { timeout: 5_000 }
          )
          expect(await readGoogleAccount(account)).toMatchObject({
            refreshToken: outcome === 'success' ? 'new-fixture-refresh' : 'old-fixture-refresh'
          })
          expect(await readGoogleAccount('another@example.test')).toBeNull()
          expect(readWillyAudit()).toContainEqual(
            expect.objectContaining({
              command: 'google.signIn.start',
              result: outcome === 'success' ? 'succeeded' : 'failed'
            })
          )
        } finally {
          await rig.dispose()
        }
      }
    )

    it('holds an unverified assistant and preserves the separate credential export gate', async () => {
      const fake = await provider()
      const { rig } = await scenario()
      try {
        const { token } = await botToolRelay.grant(assistant.id, {})
        await ownerChat(rig, false)
        expect(await localCall('google.signIn.start', { account, botToken: token })).toMatchObject({
          ok: true,
          result: { heldForOwner: expect.any(Object) }
        })
        expect(await localCall('google.client.export', { botToken: token })).toMatchObject({
          ok: false
        })
        expect(readAsks()).toHaveLength(1)
        expect(fake.exchanged).not.toHaveBeenCalled()
      } finally {
        await rig.dispose()
      }
    })
  }
)
