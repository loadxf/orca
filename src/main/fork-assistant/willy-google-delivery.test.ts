import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { botToolRelay } from '../bots/tool-relay/bot-tool-relay'
import type * as googleCredentialStore from '../google/google-credential-store'
import { deferred } from '../runtime/rpc/methods/orchestration/worker/release/worker-release.test-fixture'
import { FOREMAN, WILLY, runtime } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { willyDelegation } from './willy-delegation'
import {
  assistant,
  comment,
  ownerChat,
  recipient,
  scenario
} from './willy-owner-delivery.test-fixture'
import { readWillyAudit } from './willy-owner-authority'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const account = 'bot@example.test'
const calendar = 'named-calendar@example.test'
const guest = 'guest@example.test'
const file = 'named_file_1234567890'
const event = 'named_event'

vi.mock('../google/google-credential-store', async (original) => ({
  ...(await original<typeof googleCredentialStore>()),
  readGoogleDefaultAccount: async () => ({ email: account }),
  readGoogleAccount: async (email: string) => ({
    email,
    sub: 'fixture-google-account',
    client: { clientId: 'fixture-client', clientSecret: 'fixture-client-data' },
    status: 'connected',
    accessToken: 'fixture-access-token',
    refreshToken: 'fixture-refresh-token',
    expiresAt: Date.UTC(2100, 0, 1),
    grantedScopes: [],
    connectedAt: 0,
    services: []
  })
}))

const paths = {
  create: `/calendar/v3/calendars/${encodeURIComponent(calendar)}/events`,
  remove: `/calendar/v3/calendars/${encodeURIComponent(calendar)}/events/${event}`,
  share: `/drive/v3/files/${file}/permissions`,
  comment: `/drive/v3/files/${file}/comments`,
  send: '/gmail/v1/users/me/drafts/send'
}

function provider() {
  const writes: { method: string; path: string; body: string | null }[] = []
  const fake = {
    writes,
    waitForFile: async () => {},
    permissionStatus: 200,
    remoteFile: file
  }
  const http: typeof fetch = async (input, init) => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    if (
      url.origin !== 'https://www.googleapis.com' &&
      url.origin !== 'https://gmail.googleapis.com' &&
      url.origin !== 'https://docs.googleapis.com'
    ) {
      throw new Error('Unexpected fixture endpoint')
    }
    if (method !== 'GET') {
      writes.push({
        method,
        path: url.pathname,
        body: typeof init?.body === 'string' ? init.body : null
      })
      if (url.pathname === paths.share && fake.permissionStatus !== 200) {
        return Response.json(
          { error: { message: 'provider-private-error' } },
          { status: fake.permissionStatus }
        )
      }
      if (url.pathname === paths.send) {
        return Response.json({ id: 'sent-fixture', threadId: 'fixture-thread' })
      }
      return method === 'DELETE'
        ? new Response(null, { status: 204 })
        : Response.json({ id: event })
    }
    if (url.pathname.startsWith('/calendar/v3/users/me/calendarList/')) {
      return Response.json({ id: calendar, timeZone: 'UTC' })
    }
    if (url.pathname === paths.remove) {
      return Response.json({ id: event })
    }
    if (url.pathname === '/gmail/v1/users/me/drafts/fixture-draft') {
      return Response.json({
        id: 'fixture-draft',
        message: {
          id: 'fixture-message',
          threadId: 'fixture-thread',
          payload: {
            headers: [{ name: 'To', value: guest }]
          }
        }
      })
    }
    if (url.pathname === `/drive/v3/files/${file}`) {
      await fake.waitForFile()
      return Response.json({
        id: fake.remoteFile,
        name: 'provider-private-title',
        mimeType: 'text/plain'
      })
    }
    if (url.pathname === `/v1/documents/${file}`) {
      return Response.json({
        documentId: file,
        title: 'provider-private-title',
        revisionId: 'revision-a'
      })
    }
    throw new Error('Unexpected fixture read')
  }
  vi.stubGlobal('fetch', http)
  return fake
}

function enableGoogle(botId: string) {
  vi.mocked(runtime.bots.list).mockReturnValue(
    runtime.bots
      .list()
      .map((bot) => (bot.id === botId ? { ...bot, google: true, googleAccounts: [account] } : bot))
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  botToolRelay.close()
})

describe.skipIf(process.platform !== 'win32')(
  'verified Google operations at the provider boundary',
  () => {
    it('sends a verified named draft using the bot’s existing default account', async () => {
      const fake = provider()
      const { rig } = await scenario()
      try {
        enableGoogle(assistant.id)
        const { token } = await botToolRelay.grant(assistant.id, {})
        await ownerChat(rig)
        const result = await localCall('google.gmail.send', {
          ref: 'gmail:draft:fixture-draft',
          botToken: token
        })
        expect(result, JSON.stringify(result)).toMatchObject({
          ok: true,
          result: { account, messageRef: 'gmail:msg:sent-fixture' }
        })
        expect(fake.writes).toMatchObject([
          { method: 'POST', path: paths.send, body: '{"id":"fixture-draft"}' }
        ])
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: assistant.id,
            command: 'google.gmail.send',
            result: 'succeeded'
          })
        )
      } finally {
        await rig.dispose()
      }
    })

    it.each([
      {
        action: 'google.calendar.create',
        args: {
          account,
          calendar,
          title: 'Scoped title',
          with: [guest],
          start: '2030-01-01T11:00'
        },
        method: 'POST',
        path: paths.create
      },
      {
        action: 'google.calendar.delete',
        args: { account, calendar, ref: event, notify: false },
        method: 'DELETE',
        path: paths.remove
      },
      {
        action: 'google.drive.share',
        args: { account, ref: file, with: [guest], role: 'reader' },
        method: 'POST',
        path: paths.share
      },
      {
        action: 'google.docs.comment',
        args: { account, ref: file, text: 'Scoped content' },
        method: 'POST',
        path: paths.comment
      }
    ])(
      'executes $action once with the real verified actor and no approval card',
      async ({ action, args, method, path }) => {
        const fake = provider()
        const { rig } = await scenario()
        try {
          enableGoogle(assistant.id)
          const { token } = await botToolRelay.grant(assistant.id, {})
          const root = await ownerChat(rig)
          const params = { ...args, botToken: token }
          const result = await localCall(action, params)
          expect(result, JSON.stringify(result)).toMatchObject({ ok: true })
          expect(fake.writes).toMatchObject([{ method, path }])
          expect(readAsks()).toHaveLength(0)
          expect(readWillyAudit()).toEqual([
            expect.objectContaining({
              command: action,
              request: createHash('sha256').update(root).digest('hex'),
              actor: assistant.id,
              grantId: null,
              result: 'succeeded'
            })
          ])
          const replay = await localCall(action, params)
          expect(replay).toMatchObject({ ok: true, result: { heldForOwner: expect.any(Object) } })
          expect(fake.writes).toHaveLength(1)
        } finally {
          await rig.dispose()
        }
      }
    )

    it('keeps a one-use task grant bound to its exact Google account, file and recipient', async () => {
      const fake = provider()
      const { rig, delivered } = await scenario()
      try {
        enableGoogle(recipient.id)
        const { token } = await botToolRelay.grant(recipient.id, {})
        const receipt = await comment()
        await delivered(WILLY, receipt.mailbox)
        const args = { account, ref: file, with: [guest], role: 'reader' }
        const sent = await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          type: 'handoff',
          subject: 'Share the named file with one reader',
          delegation: [{ action: 'google.drive.share', args }]
        })
        expect(sent).toMatchObject({ ok: true, result: { ownerGrantId: expect.any(String) } })
        await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        for (const change of [
          { account: 'switched@example.test' },
          { ref: 'different_file_12345678' },
          { with: ['different-reader@example.test'] },
          { role: 'writer' }
        ]) {
          expect(
            await localCall('google.drive.share', { ...args, ...change, botToken: token }, FOREMAN)
          ).toMatchObject({ ok: false })
        }
        expect(fake.writes).toHaveLength(0)
        const calls = await Promise.all([
          localCall('google.drive.share', { ...args, botToken: token }, FOREMAN),
          localCall('google.drive.share', { ...args, botToken: token }, FOREMAN)
        ])
        expect(
          calls.filter(({ ok }) => ok),
          JSON.stringify(calls)
        ).toHaveLength(1)
        expect(fake.writes).toMatchObject([
          {
            path: paths.share,
            body: JSON.stringify({ type: 'user', role: 'reader', emailAddress: guest })
          }
        ])
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: recipient.id,
            grantId: expect.any(String),
            command: 'google.drive.share',
            request: createHash('sha256').update(receipt.root).digest('hex'),
            result: 'succeeded'
          })
        )
        const audit = JSON.stringify(readWillyAudit())
        for (const privateValue of [account, guest, file, token, 'provider-private-title']) {
          expect(audit).not.toContain(privateValue)
        }
        expect(
          await localCall('google.drive.share', { ...args, botToken: token }, FOREMAN)
        ).toMatchObject({ ok: false })
        expect(fake.writes).toHaveLength(1)
      } finally {
        await rig.dispose()
      }
    })

    it('rechecks delegation immediately before the provider write after resolving the target', async () => {
      const fake = provider()
      const { rig, delivered } = await scenario()
      const loading = deferred<void>()
      const resume = deferred<void>()
      fake.waitForFile = () => {
        loading.resolve()
        return resume.promise
      }
      try {
        enableGoogle(recipient.id)
        const { token } = await botToolRelay.grant(recipient.id, {})
        await ownerChat(rig)
        const args = { account, ref: file, with: [guest], role: 'reader' }
        expect(
          await localCall('orchestration.send', {
            from: formatOrcaSessionAddress(WILLY),
            to: 'bot:Foreman',
            chat: FOREMAN,
            type: 'handoff',
            subject: 'Share a named file',
            delegation: [{ action: 'google.drive.share', args }]
          })
        ).toMatchObject({ ok: true })
        await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        const pending = localCall('google.drive.share', { ...args, botToken: token }, FOREMAN)
        expect(await Promise.race([loading.promise.then(() => 'provider-ready'), pending])).toBe(
          'provider-ready'
        )
        const grant = willyDelegation()?.forSession(FOREMAN)
        expect(grant).toBeDefined()
        if (grant) {
          willyDelegation()?.revoke(grant.id)
        }
        resume.resolve()
        expect(await pending).toMatchObject({ ok: false })
        expect(fake.writes).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            actor: recipient.id,
            command: 'google.drive.share',
            result: 'failed'
          })
        )
      } finally {
        resume.resolve()
        await rig.dispose()
      }
    })
  }
)
