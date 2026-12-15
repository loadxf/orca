import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import type * as osModule from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { googleSignInScopes } from '../../shared/google/google-scopes'
import type { ProviderCheckTarget } from '../../shared/rpc-contract/provider-check-params'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import { botHomeFolder } from '../bots/bot-home'
import {
  commitBotToolOAuth,
  readBotToolOAuth,
  useBotToolCredentialsRoot as setBotToolCredentialsRoot
} from '../bots/bot-tool-credentials'
import { botToolsPath, writeBotToolServers } from '../bots/bot-tools-file'
import { setBotToolOAuthDeps } from '../bots/tool-oauth/bot-tool-oauth'
import { setBotToolSignInBrowser } from '../bots/tool-oauth/bot-tool-sign-in-browser-slot'
import { GoogleConnect, installGoogleConnect } from '../google/google-connect'
import { readGoogleAccount } from '../google/google-credential-store'
import { changeHostEntries } from '../mcp-servers/mcp-host-list'
import { mcpHostListFolder } from '../mcp-servers/mcp-host-list-folder'
import { initOrcaProfilePaths } from '../orca-profiles/profile-storage-paths'
import { installOrcaServerSignIn, OrcaServerSignIn } from '../orca-profiles/orca-server-sign-in'
import { testState } from '../persistence/persistence-test-harness'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { WILLY_PROVIDER_CHECK_METHODS } from '../runtime/rpc/methods/willy-provider-checks'
import { assistantAskIpc, FOREMAN, runtime, WILLY } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import {
  assistant,
  CODER,
  comment,
  ownerChat,
  recipient,
  scenario
} from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const Status = z.strictObject({
  flowId: z.uuid(),
  revision: z.number(),
  provider: z.string(),
  state: z.string()
})
const account = 'name@example.test'
const issuer = 'https://provider.example.test'
const resource = `${issuer}/mcp`

const home = vi.hoisted(() => ({ path: '' }))
vi.mock('node:os', async (original) => {
  const os = await original<typeof osModule>()
  const { mkdtempSync } = await import('node:fs')
  const { join } = await import('node:path')
  home.path = mkdtempSync(join(os.tmpdir(), 'orca-provider-browser-home-'))
  return { ...os, homedir: () => home.path }
})

function browser() {
  const opened = Promise.withResolvers<URL>()
  const open = vi.fn(async (url: string) => opened.resolve(new URL(url)))
  setBotToolSignInBrowser(open)
  return { open, opened: opened.promise }
}

async function startCheck(target: ProviderCheckTarget) {
  const reply = await localCall('bots.providerCheck.start', target)
  if (!reply.ok) {
    throw new Error(JSON.stringify(reply))
  }
  return Status.parse(reply.result)
}

async function checkStatus(flowId: string, state: string) {
  await vi.waitFor(
    async () => {
      const reply = await localCall('bots.providerCheck.wait', { flowId })
      if (!reply.ok) {
        throw new Error(JSON.stringify(reply))
      }
      expect(Status.parse(reply.result).state).toBe(state)
    },
    { timeout: 5_000 }
  )
}

async function returnFromBrowser(url: URL, params: Record<string, string>) {
  const redirect = new URL(url.searchParams.get('redirect_uri') ?? '')
  expect(redirect.hostname).toBe('127.0.0.1')
  redirect.searchParams.set('state', url.searchParams.get('state') ?? '')
  for (const [key, value] of Object.entries(params)) {
    redirect.searchParams.set(key, value)
  }
  const response = await fetch(redirect, { redirect: 'error' })
  await response.text()
  return response.status
}

async function freeLoopbackPort() {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  await new Promise<void>((resolve) => server.close(() => resolve()))
  if (!address || typeof address === 'string') {
    throw new Error('Expected a local callback port.')
  }
  return address.port
}

async function toolFixture(provider: 'bot-tool' | 'mcp-server', firstEnrollment = false) {
  initOrcaProfilePaths()
  const folder = provider === 'bot-tool' ? botHomeFolder(assistant) : mcpHostListFolder()
  expect(relative(testState.dir, folder)).toMatch(/^(?:bots|mcp-servers)\b/)
  setBotToolCredentialsRoot(await mkdtemp(join(tmpdir(), 'orca-check-tool-vault-')))
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(value),
    decryptString: (value) => value.toString(),
    describeProtectionGap: () => null
  })
  const id = randomUUID()
  const credential = randomUUID()
  const server = { name: 'fixture-tool', url: resource, transport: 'http' as const, credential }
  const port = await freeLoopbackPort()
  commitBotToolOAuth(folder, credential, () => ({
    url: resource,
    grant: 1,
    record: firstEnrollment
      ? { resource }
      : {
          issuer,
          resource,
          client: { client_id: 'fixture-app' },
          redirectUri: `http://127.0.0.1:${port}/callback`,
          scope: 'read offline_access',
          tokens: { access_token: randomUUID(), token_type: 'Bearer' }
        }
  }))
  await (provider === 'bot-tool'
    ? writeBotToolServers(folder, [server])
    : changeHostEntries(folder, () => [{ id, server, extras: { id } }]))
  const fetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
    switch (String(input)) {
      case resource:
        return new Response(null, {
          status: 401,
          headers: {
            'www-authenticate': `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource/mcp", scope="read"`
          }
        })
      case `${issuer}/.well-known/oauth-protected-resource/mcp`:
        return Response.json({ resource, authorization_servers: [issuer] })
      case `${issuer}/.well-known/oauth-authorization-server`:
        return Response.json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          registration_endpoint: `${issuer}/register`,
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none'],
          authorization_response_iss_parameter_supported: true
        })
      case `${issuer}/register`:
        if (firstEnrollment) {
          const metadata: unknown = JSON.parse(String(init?.body))
          if (typeof metadata !== 'object' || metadata === null) {
            throw new Error('Missing OAuth client registration metadata.')
          }
          return Response.json({ ...metadata, client_id: 'fixture-app' }, { status: 201 })
        }
        break
      case `${issuer}/token`:
        if (firstEnrollment) {
          return Response.json({ access_token: randomUUID(), token_type: 'Bearer', scope: 'read' })
        }
        break
      default:
        break
    }
    throw new Error('Unexpected request from an OAuth check.')
  })
  setBotToolOAuthDeps({ fetch, lookup: async () => ['93.184.216.34'] })
  return {
    fetch,
    target: provider === 'bot-tool' ? server.name : id,
    read: async () => ({
      serverFile: await readFile(botToolsPath(folder), 'utf8'),
      credential: readBotToolOAuth(folder, credential)
    })
  }
}

afterEach(() => {
  setBotToolSignInBrowser(null)
  setBotToolOAuthDeps({})
  installOrcaServerSignIn(null)
  installGoogleConnect(null)
  setBotToolCredentialsRoot(null)
  _resetSecretStoreForTests()
})

describe.skipIf(process.platform !== 'win32')('Willy provider browser checks', () => {
  it.each(['direct', 'grant', 'revoked'] as const)(
    'authorizes the actual first tool enrollment at the credential write (%s)',
    async (variant) => {
      const { rig, delivered } = await scenario()
      try {
        const provider = variant === 'direct' ? 'bot-tool' : 'mcp-server'
        const fake = await toolFixture(provider, true)
        const namespace = provider === 'bot-tool' ? 'bots.tools.signIn' : 'mcpServers.signIn'
        const params = {
          ...(provider === 'bot-tool'
            ? { botId: assistant.id, name: fake.target }
            : { id: fake.target }),
          mode: 'routed',
          enrollment: { url: resource, issuer, resource, scope: ['read'] }
        }
        const tab = browser()
        await ownerChat(rig)
        const session = variant === 'direct' ? WILLY : FOREMAN
        if (variant !== 'direct') {
          expect(
            await localCall('orchestration.send', {
              from: formatOrcaSessionAddress(WILLY),
              to: 'bot:Foreman',
              chat: FOREMAN,
              type: 'handoff',
              subject: 'Enroll the exact configured test tool',
              delegation: [{ action: `${namespace}.start`, args: params }]
            })
          ).toMatchObject({ ok: true })
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
          expect(
            await localCall(
              `${namespace}.start`,
              { ...params, enrollment: { ...params.enrollment, scope: ['write'] } },
              FOREMAN
            )
          ).toMatchObject({ ok: false })
        }
        const started = await localCall(`${namespace}.start`, params, session)
        expect(started).toMatchObject({ ok: true, result: { state: 'waiting', hostBrowser: true } })
        const flow = z
          .strictObject({
            flowId: z.string(),
            revision: z.number(),
            expiresAt: z.number(),
            state: z.string(),
            hostBrowser: z.literal(true)
          })
          .parse(started.ok && started.result)
        const url = await tab.opened
        expect(url.searchParams.get('scope')).toBe('read')
        expect((await fake.read()).credential?.record.tokens).toBeUndefined()
        expect(
          await returnFromBrowser(url, { state: randomUUID(), code: randomUUID(), iss: issuer })
        ).toBe(400)
        expect(
          await localCall(
            `${namespace}.finish`,
            { flowId: flow.flowId, query: `code=${randomUUID()}&state=invalid` },
            session
          )
        ).toMatchObject({ ok: false })
        expect(await localCall(`${namespace}.wait`, { flowId: flow.flowId }, CODER)).toMatchObject({
          ok: false
        })
        if (variant === 'revoked') {
          const owner = assistantAskIpc()
          const ownerView = z
            .object({ grants: z.array(z.object({ id: z.string() })) })
            .parse(await owner('willyDelegation', true, undefined))
          expect(await owner('willyDelegation', true, ownerView.grants[0]?.id)).toMatchObject({
            grants: []
          })
        }
        await returnFromBrowser(url, { code: randomUUID(), iss: issuer })
        const wanted = variant === 'revoked' ? 'failed' : 'done'
        expect(
          await localCall(`${namespace}.wait`, { flowId: flow.flowId }, session)
        ).toMatchObject({ ok: true, result: { state: wanted } })
        expect(Boolean((await fake.read()).credential?.record.tokens)).toBe(variant !== 'revoked')
        expect(fake.fetch.mock.calls.some(([path]) => String(path) === `${issuer}/token`)).toBe(
          variant !== 'revoked'
        )
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: variant === 'direct' ? assistant.id : recipient.id,
            command: `${namespace}.start`,
            grantId: variant === 'direct' ? null : expect.any(String),
            result: variant === 'revoked' ? 'failed' : 'succeeded'
          })
        )
        expect(readAsks()).toHaveLength(0)
      } finally {
        await rig.dispose()
      }
    }
  )

  it.each([
    ['direct', 'match'],
    ['grant', 'match'],
    ['direct', 'mismatch'],
    ['direct', 'denied']
  ] as const)(
    'enrolls the named Google account only after the provider exchange (%s, %s)',
    async (variant, outcome) => {
      const { rig, delivered } = await scenario()
      const email = `enroll-${variant}-${outcome}@example.test`
      try {
        const tab = browser()
        const clientSecret = randomUUID()
        const scopes = googleSignInScopes(['files'])
        const tokens = {
          access_token: randomUUID(),
          refresh_token: randomUUID(),
          expires_in: 3600,
          scope: scopes.join(' '),
          id_token: `e30.${Buffer.from(JSON.stringify({ sub: 'fixture-account', email: outcome === 'match' ? email : 'mismatch@example.test', email_verified: true })).toString('base64url')}.fixture`
        }
        const http = vi.fn(async (input: string | URL | Request) =>
          String(input) === 'https://oauth2.googleapis.com/token'
            ? Response.json(tokens)
            : Response.json({})
        )
        installGoogleConnect(
          new GoogleConnect({
            http,
            openBrowser: tab.open,
            client: () => ({
              clientId: 'fixture-app',
              clientSecret,
              savedAt: 1,
              source: 'imported'
            })
          })
        )
        await ownerChat(rig)
        const args = {
          account: email,
          services: ['files'],
          enrollment: { clientId: 'fixture-app' }
        }
        const session = variant === 'grant' ? FOREMAN : WILLY
        if (variant === 'grant') {
          expect(
            await localCall('orchestration.send', {
              from: formatOrcaSessionAddress(WILLY),
              to: 'bot:Foreman',
              chat: FOREMAN,
              type: 'handoff',
              subject: 'Enroll one Google account for files',
              delegation: [{ action: 'google.signIn.start', args }]
            })
          ).toMatchObject({ ok: true })
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
          expect(
            await localCall('google.signIn.start', { ...args, services: ['gmail'] }, FOREMAN)
          ).toMatchObject({ ok: false })
        }
        const started = await localCall('google.signIn.start', args, session)
        expect(started).toMatchObject({ ok: true, result: { providerCheck: true } })
        const { flowId } = z.object({ flowId: z.string() }).parse(started.ok && started.result)
        const url = await tab.opened
        expect(await readGoogleAccount(email)).toBeNull()
        expect(url.searchParams.get('scope')?.split(' ')).toEqual(scopes)
        await returnFromBrowser(
          url,
          outcome === 'denied' ? { error: 'access_denied' } : { code: randomUUID() }
        )
        await vi.waitFor(async () => {
          expect(await localCall('google.signIn.wait', { flowId }, session)).toMatchObject({
            ok: true,
            result: { phase: outcome === 'match' ? 'signedIn' : 'failed' }
          })
        })
        expect(Boolean(await readGoogleAccount(email))).toBe(outcome === 'match')
        expect(await readGoogleAccount('mismatch@example.test')).toBeNull()
        if (outcome === 'denied') {
          expect(http).not.toHaveBeenCalled()
        }
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            command: 'google.signIn.start',
            actor: variant === 'grant' ? recipient.id : assistant.id,
            grantId: variant === 'grant' ? expect.any(String) : null,
            result: outcome === 'match' ? 'succeeded' : 'failed',
            providerOutcome:
              outcome === 'match' ? 'verified' : outcome === 'denied' ? 'denied' : 'failed'
          })
        )
        expect(JSON.stringify(readWillyAudit())).not.toContain(tokens.refresh_token)
        expect(readAsks()).toHaveLength(0)
      } finally {
        await rig.dispose()
      }
    }
  )
  it.each([
    ['bot-tool', 'returned'],
    ['mcp-server', 'denied']
  ] as const)(
    'runs %s with the stored issuer, client and scope and preserves the credential',
    async (provider, outcome) => {
      const { rig } = await scenario()
      try {
        const fake = await toolFixture(provider)
        const saved = await fake.read()
        expect(saved.credential?.record.client?.client_id).toBe('fixture-app')
        const tab = browser()
        const root = await ownerChat(rig)
        const { flowId } = await startCheck(
          provider === 'bot-tool' ? { provider, name: fake.target } : { provider, id: fake.target }
        )
        const url = await tab.opened
        await checkStatus(flowId, 'pending')
        expect(url.searchParams.get('scope')).toBe('read')
        expect(url.searchParams.get('client_id')).toBe('fixture-app')
        expect(
          await returnFromBrowser(url, { state: randomUUID(), code: randomUUID(), iss: issuer })
        ).toBe(400)
        await checkStatus(flowId, 'pending')
        await returnFromBrowser(
          url,
          outcome === 'denied'
            ? { error: 'access_denied', iss: issuer }
            : { code: randomUUID(), iss: issuer }
        )
        await checkStatus(flowId, outcome)
        expect(tab.open).toHaveBeenCalledOnce()
        expect(await fake.read()).toEqual(saved)
        expect(fake.fetch.mock.calls.map(([url]) => String(url))).not.toContain(`${issuer}/token`)
        expect(fake.fetch.mock.calls.map(([url]) => String(url))).not.toContain(
          `${issuer}/register`
        )
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: assistant.id,
            command: 'bots.providerCheck.start',
            request: createHash('sha256').update(root).digest('hex'),
            providerOutcome: outcome,
            result: outcome === 'returned' ? 'succeeded' : 'failed'
          })
        )
        expect(JSON.stringify(readWillyAudit())).not.toContain(root)
        expect(JSON.stringify(readWillyAudit())).not.toContain(issuer)
      } finally {
        await rig.dispose()
      }
    }
  )

  it.each(['returned', 'denied', 'expired'] as const)(
    'uses the actual Orca server approval poll and never changes the signed-in account (%s)',
    async (outcome) => {
      const { rig } = await scenario()
      try {
        const state = Promise.withResolvers<void>()
        const showVerificationCode = vi.fn(() => true)
        const signInWithCode = vi.fn()
        let now = 0
        const providerPoll = vi.fn(async () =>
          outcome === 'returned'
            ? { status: 'approved' as const, code: randomUUID(), redirectUri: `${issuer}/return` }
            : { status: 'denied' as const }
        )
        installOrcaServerSignIn(
          new OrcaServerSignIn({
            account: {
              signInWithCode,
              getAuthStatus: () => ({
                state: 'local',
                activeProfileId: 'test-profile',
                configured: true,
                persistence: 'none'
              }),
              selectOrg: vi.fn(),
              signOut: vi.fn(),
              refreshAuth: vi.fn()
            },
            env: { ORCA_CLOUD_API_URL: issuer, ORCA_CLOUD_CLIENT_ID: 'fixture-desktop' },
            startRequest: async (_config, request, _signal, move) => {
              expect(request).toMatchObject({ scope: 'openid', localProfileId: 'test-profile' })
              expect(move).toBeUndefined()
              return {
                requestId: randomUUID(),
                claimToken: randomUUID(),
                userCode: 'V3R1-FY00',
                verificationUrl: `${issuer}/verify`,
                intervalSeconds: 1,
                expiresInSeconds: 30
              }
            },
            closeRequest: async () => {},
            probe: async () => true,
            approval: {
              now: () => now,
              sleep: async () => {
                await state.promise
                if (outcome === 'expired') {
                  now += 31_000
                }
              },
              poll: providerPoll
            },
            showVerificationCode
          })
        )
        const tab = browser()
        await ownerChat(rig)
        const { flowId } = await startCheck({ provider: 'orca' })
        expect((await tab.opened).href).toBe(`${issuer}/verify`)
        await checkStatus(flowId, 'pending')
        expect(
          await localCall('bots.providerCheck.start', { provider: 'google', account })
        ).toMatchObject({ ok: false })
        expect(showVerificationCode).toHaveBeenCalledWith('V3R1-FY00')
        for (const session of [FOREMAN, CODER]) {
          expect(await localCall('bots.providerCheck.wait', { flowId }, session)).toMatchObject({
            ok: false
          })
        }
        expect(
          await localCall('bots.providerCheck.wait', { flowId, code: randomUUID() })
        ).toMatchObject({ ok: false })
        state.resolve()
        await checkStatus(flowId, outcome)
        expect(signInWithCode).not.toHaveBeenCalled()
        expect(providerPoll).toHaveBeenCalledTimes(outcome === 'expired' ? 0 : 1)
        expect(readAsks()).toHaveLength(0)
        expect(JSON.stringify(readWillyAudit())).not.toContain('V3R1-FY00')
      } finally {
        await rig.dispose()
      }
    }
  )

  it.each([account, 'other@example.test'])(
    'checks a Google identity through the named online app without a connection (%s)',
    async (returned) => {
      const { rig, delivered } = await scenario()
      try {
        const clientSecret = randomUUID()
        const http = vi.fn(async () =>
          Response.json({
            access_token: randomUUID(),
            expires_in: 3600,
            scope: 'openid email',
            id_token: `e30.${Buffer.from(JSON.stringify({ sub: 'fixture-subject', email: returned, email_verified: true })).toString('base64url')}.fixture`
          })
        )
        installGoogleConnect(
          new GoogleConnect({
            client: () => ({ clientId: 'fixture', clientSecret, savedAt: 1, source: 'imported' }),
            http
          })
        )
        const tab = browser()
        if (returned === account) {
          const ownerComment = await comment()
          await delivered(WILLY, ownerComment.mailbox)
        } else {
          await ownerChat(rig)
        }
        const { flowId } = await startCheck({ provider: 'google', account })
        const url = await tab.opened
        await checkStatus(flowId, 'pending')
        expect(url.searchParams.get('access_type')).toBe('online')
        expect(url.searchParams.get('scope')).toBe('openid email')
        await returnFromBrowser(url, { code: randomUUID() })
        await checkStatus(flowId, returned === account ? 'verified' : 'failed')
        expect(http).toHaveBeenCalledOnce()
        expect(await readGoogleAccount(account)).toBeNull()
        expect(await readGoogleAccount(returned)).toBeNull()
        expect(readAsks()).toHaveLength(0)
        expect(JSON.stringify(readWillyAudit())).not.toContain(account)
      } finally {
        await rig.dispose()
      }
    }
  )

  it('refuses an unverified chat, ordinary bots and paired callers before opening a browser', async () => {
    const { rig } = await scenario()
    try {
      const tab = browser()
      await ownerChat(rig, false)
      for (const session of [undefined, FOREMAN, CODER]) {
        expect(
          await localCall('bots.providerCheck.start', { provider: 'orca' }, session)
        ).toMatchObject({ ok: false })
      }
      const remote = new RpcDispatcher({ runtime, methods: WILLY_PROVIDER_CHECK_METHODS })
      for (const agent of [undefined, true] as const) {
        expect(
          await remote.dispatch(
            {
              id: randomUUID(),
              authToken: 'fixture',
              method: 'bots.providerCheck.start',
              params: { provider: 'orca' }
            },
            {
              caller: { kind: 'paired-device', deviceId: 'fixture-device', agent },
              pairedDeviceId: 'fixture-device',
              clientKind: 'mobile'
            }
          )
        ).toMatchObject({ ok: false })
      }
      expect(tab.open).not.toHaveBeenCalled()
      expect(readAsks()).toHaveLength(0)
    } finally {
      await rig.dispose()
    }
  })

  it('keeps connection and tool reach gates and rejects a tainted owner turn', async () => {
    const { rig } = await scenario()
    try {
      const tab = browser()
      await ownerChat(rig)
      for (const [method, params] of [
        ['orcaAccount.signIn.start', { approveInBrowser: true }],
        ['mcpServers.signIn.start', { id: randomUUID(), mode: 'routed' }],
        ['bots.tools.signIn.start', { botId: assistant.id, name: 'fixture', mode: 'routed' }],
        ['bots.composio.connect', { botId: assistant.id, app: 'github' }]
      ] as const) {
        expect(await localCall(method, params)).toMatchObject({
          ok: true,
          result: { heldForOwner: { askId: expect.any(String) } }
        })
      }
      expect(
        await localCall('bots.connect.start', { source: 'github', switchAccount: true })
      ).toMatchObject({ ok: true, result: { heldForOwner: { askId: expect.any(String) } } })
      expect(await localCall('orchestration.check', { peek: true, unread: false })).toMatchObject({
        ok: true
      })
      expect(await localCall('bots.providerCheck.start', { provider: 'orca' })).toMatchObject({
        ok: false
      })
      expect(tab.open).not.toHaveBeenCalled()
      expect(readAsks()).toHaveLength(5)
    } finally {
      await rig.dispose()
    }
  })
})
