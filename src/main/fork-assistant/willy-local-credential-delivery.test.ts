import type * as LinearSdk from '../linear/requests/linear-sdk'
import { randomUUID } from 'node:crypto'
import type * as Os from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import {
  LOCAL_CREDENTIAL_PROMPT,
  LOCAL_CREDENTIAL_REPLY
} from '../../shared/agent-accounts/local-enrollment-prompt'
import { LOCAL_ACCOUNT_ENROLL } from '../../shared/rpc-contract/accounts/local-account-enrollment-params'
import { getBitbucketConnectionStatus } from '../bitbucket/credential-connection'
import { setBotToolSignInBrowser } from '../bots/tool-oauth/bot-tool-sign-in-browser-slot'
import { getStatus as getJiraStatus } from '../jira/client'
import { getStatus as getLinearStatus } from '../linear/accounts/linear-account-client'
import { setMainHttpClient } from '../network/http-client'
import { testState } from '../persistence/persistence-test-harness'
import { setRuntimeDesktopSurface } from '../runtime/construction/runtime-desktop-surface'
import { withDesktopAutomation } from '../runtime/local-enrollment-interaction'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { ACCOUNT_METHODS } from '../runtime/rpc/methods/accounts/accounts'
import { assistantAskIpc, FOREMAN, runtime, WILLY } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { assistant, ownerChat, recipient, scenario } from './willy-owner-delivery.test-fixture'
import { readWillyAudit } from './willy-owner-authority'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const { linearProvider, sandbox } = vi.hoisted(() => ({
  linearProvider: vi.fn(),
  sandbox: { home: '' }
}))

vi.mock('node:os', async (original) => {
  const os = await original<typeof Os>()
  const { mkdtempSync } = await import('node:fs')
  const { join } = await import('node:path')
  const home = mkdtempSync(join(os.tmpdir(), 'orca-credential-enrollment-'))
  return { ...os, homedir: () => sandbox.home || home }
})

vi.mock('../linear/requests/linear-sdk', async (original) => ({
  ...(await original<typeof LinearSdk>()),
  createLinearClient: linearProvider
}))

const startView = z.strictObject({ flowId: z.uuid(), state: z.literal('waiting') })
const email = 'fixture@example.test'
const site = 'https://fixture.atlassian.net'
const accountId = 'fixture-user'
const userId = 'ba62b3eb-2e3d-4ae0-a494-c9af40de2da8'
const organizationId = 'f7ccfb75-9f29-431a-938c-b5dca5fbb1aa'

function credentialPrompt() {
  sandbox.home = testState.dir
  const response = Promise.withResolvers<{ requestId: string; credentials: unknown }>()
  const show = vi.fn(() => response.promise)
  setRuntimeDesktopSurface({
    showNotification: () => false,
    trustedWindowId: () => 42,
    hasWindow: () => true,
    hasLiveRenderer: () => true,
    sendToWindow: () => true,
    requestRenderer: vi.fn().mockImplementation(show)
  })
  setBotToolSignInBrowser(async () => {
    throw new Error('Credential entry must stay in Orca.')
  })
  return {
    show,
    respond: (credentials: unknown) => response.resolve({ requestId: randomUUID(), credentials })
  }
}

async function waitForCredential(flowId: string, state: string, session: string) {
  await vi.waitFor(async () => {
    expect(await localCall('accounts.localEnrollStatus', { flowId }, session)).toMatchObject({
      ok: true,
      result: { flowId, state }
    })
  })
}

afterEach(() => {
  setRuntimeDesktopSurface(null)
  setBotToolSignInBrowser(null)
  setMainHttpClient(null)
  vi.unstubAllGlobals()
})

describe.skipIf(process.platform !== 'win32')('trusted local credential enrollment', () => {
  it.each([
    ['linear', false],
    ['linear', true],
    ['jira', false],
    ['bitbucket', false],
    ['bitbucket', true]
  ] as const)(
    'publishes a real %s credential after trusted entry and provider verification (delegated: %s)',
    async (provider, delegated) => {
      const { rig, delivered } = await scenario()
      const { show, respond } = credentialPrompt()
      const marker = randomUUID()
      const providerReply = Promise.withResolvers<Response>()
      const linearReply = Promise.withResolvers<object>()
      const fetchProvider = vi.fn(() => providerReply.promise)
      linearProvider.mockReturnValue({ viewer: linearReply.promise })
      setMainHttpClient({ fetch: fetchProvider, proxySession: () => null })
      vi.stubGlobal('fetch', fetchProvider)
      try {
        await ownerChat(rig)
        const target = provider === 'linear' ? { organizationId, userId } : { accountId }
        const args = { provider, ...(delegated ? { target } : {}) }
        let grantId: string | null = null
        if (delegated) {
          const sent = await localCall('orchestration.send', {
            from: formatOrcaSessionAddress(WILLY),
            to: 'bot:Foreman',
            chat: FOREMAN,
            type: 'handoff',
            subject: 'Connect the named provider account',
            delegation: [{ action: LOCAL_ACCOUNT_ENROLL, args }]
          })
          grantId = z.object({ ownerGrantId: z.uuid() }).parse(sent.ok && sent.result).ownerGrantId
          await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        }
        const session = delegated ? FOREMAN : WILLY
        const actor = delegated ? recipient : assistant
        const pending = await localCall(LOCAL_ACCOUNT_ENROLL, args, session)
        const { flowId } = startView.parse(pending.ok && pending.result)
        await vi.waitFor(() =>
          expect(show).toHaveBeenCalledWith(
            42,
            expect.objectContaining({
              channel: LOCAL_CREDENTIAL_PROMPT,
              replyChannel: LOCAL_CREDENTIAL_REPLY,
              mainFrameOnly: true,
              payload: expect.objectContaining({ provider, actorName: actor.name })
            })
          )
        )
        await expect(withDesktopAutomation(async () => true)).rejects.toThrow('Desktop automation')
        expect(fetchProvider).not.toHaveBeenCalled()
        expect(readAsks()).toHaveLength(0)
        respond({
          token: marker,
          ...(provider !== 'linear' ? { email } : {}),
          ...(provider === 'jira' ? { site } : {})
        })
        if (provider === 'linear') {
          linearReply.resolve({
            id: userId,
            email,
            displayName: 'Fixture',
            organization: { id: organizationId, name: 'Fixture organization' }
          })
        } else {
          providerReply.resolve(
            Response.json(provider === 'jira' ? { accountId } : { account_id: accountId })
          )
        }
        await waitForCredential(flowId, 'connected', session)
        if (provider === 'linear') {
          expect(await getLinearStatus()).toMatchObject({
            connected: true,
            activeWorkspaceId: organizationId
          })
        } else if (provider === 'jira') {
          expect(await getJiraStatus()).toMatchObject({ connected: true, viewer: { accountId } })
        } else {
          expect(await getBitbucketConnectionStatus()).toMatchObject({
            configured: true,
            source: 'stored',
            account: accountId
          })
        }
        await expect(withDesktopAutomation(async () => true)).resolves.toBe(true)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: actor.id,
            grantId,
            command: LOCAL_ACCOUNT_ENROLL,
            providerOutcome: 'verified',
            result: 'succeeded'
          })
        )
        expect(JSON.stringify({ pending, audit: readWillyAudit() }).includes(marker)).toBe(false)
      } finally {
        respond(null)
        await rig.dispose()
      }
    }
  )

  it.each(['connected', 'wrong-site', 'wrong-account', 'revoked', 'declined'] as const)(
    'binds delegated Jira entry before contact and publication (%s)',
    async (outcome) => {
      const { rig, delivered } = await scenario()
      const { show, respond } = credentialPrompt()
      const fetchProvider = vi.fn(async () =>
        Response.json({ accountId: outcome === 'wrong-account' ? 'other-account' : accountId })
      )
      setMainHttpClient({ fetch: fetchProvider, proxySession: () => null })
      try {
        await ownerChat(rig)
        const params = { provider: 'jira', target: { site, accountId } }
        const delivery = await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          subject: 'Connect this exact Jira account',
          type: 'handoff',
          delegation: [{ action: LOCAL_ACCOUNT_ENROLL, args: params }]
        })
        const { ownerGrantId } = z
          .object({ ownerGrantId: z.uuid() })
          .parse(delivery.ok && delivery.result)
        await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        expect(
          await localCall(
            LOCAL_ACCOUNT_ENROLL,
            { ...params, target: { site, accountId: 'other' } },
            FOREMAN
          )
        ).toMatchObject({ ok: false })
        const phone = await new RpcDispatcher({
          runtime,
          methods: ACCOUNT_METHODS,
          callerScope: { kind: 'mobile' }
        }).dispatch({
          id: randomUUID(),
          authToken: 'fixture',
          method: LOCAL_ACCOUNT_ENROLL,
          params
        })
        expect(phone).toMatchObject({ ok: false })
        expect(show).not.toHaveBeenCalled()
        const pending = await localCall(LOCAL_ACCOUNT_ENROLL, params, FOREMAN)
        const { flowId } = startView.parse(pending.ok && pending.result)
        await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(1))
        if (outcome === 'revoked') {
          await assistantAskIpc()('willyDelegation', true, ownerGrantId)
        }
        respond(
          outcome === 'declined'
            ? null
            : {
                token: randomUUID(),
                email,
                site: outcome === 'wrong-site' ? 'https://different.atlassian.net' : site
              }
        )
        await waitForCredential(
          flowId,
          outcome === 'connected'
            ? 'connected'
            : outcome === 'declined'
              ? 'declined'
              : outcome === 'revoked'
                ? 'expired'
                : 'failed',
          FOREMAN
        )
        expect(fetchProvider).toHaveBeenCalledTimes(
          outcome === 'connected' || outcome === 'wrong-account' ? 1 : 0
        )
        expect(await getJiraStatus()).toMatchObject({ connected: outcome === 'connected' })
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: recipient.id,
            grantId: ownerGrantId,
            result: outcome === 'connected' ? 'succeeded' : 'failed'
          })
        )
      } finally {
        respond(null)
        await rig.dispose()
      }
    }
  )
})
