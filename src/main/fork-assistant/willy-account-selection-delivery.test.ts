import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import type * as osModule from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setMainHttpClient } from '../network/http-client'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { FOREMAN, WILLY } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { assistant, ownerChat, recipient, scenario } from './willy-owner-delivery.test-fixture'
import { readWillyAudit } from './willy-owner-authority'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const paths = vi.hoisted(() => ({ home: '' }))
vi.mock('node:os', async (original) => {
  const os = await original<typeof osModule>()
  const { mkdtempSync } = await import('node:fs')
  const { join } = await import('node:path')
  paths.home = mkdtempSync(join(os.tmpdir(), 'orca-owner-selection-setup-'))
  return { ...os, homedir: () => paths.home }
})

async function registry(provider: 'linear' | 'jira', ids = ['first-account', 'second-account']) {
  paths.home = await mkdtemp(join(tmpdir(), 'orca-owner-selection-'))
  const root = join(paths.home, '.orca')
  const tokenDir = join(root, `${provider}-tokens`)
  const name = provider === 'linear' ? 'linear-workspaces.json' : 'jira-sites.json'
  const file = join(root, name)
  await mkdir(tokenDir, { recursive: true })
  for (const id of ids) {
    await writeFile(
      join(tokenDir, `${Buffer.from(id).toString('base64url')}.enc`),
      'synthetic-token'
    )
  }
  await writeFile(
    file,
    JSON.stringify(
      provider === 'linear'
        ? {
            version: 1,
            activeWorkspaceId: ids[0],
            selectedWorkspaceId: ids[0],
            workspaces: ids.map((id) => ({
              id,
              organizationId: id,
              organizationName: id,
              displayName: id,
              email: null,
              credentialRevision: 3
            }))
          }
        : {
            version: 1,
            activeSiteId: 'first-account',
            selectedSiteId: 'first-account',
            sites: ['first-account', 'second-account'].map((id) => ({
              id,
              siteUrl: `https://${id}.example.test`,
              accountId: id,
              displayName: id,
              email: 'fixture@example.test'
            }))
          }
    )
  )
  return async (): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'))
}

afterEach(() => {
  setMainHttpClient(null)
  vi.unstubAllGlobals()
})

describe.skipIf(process.platform !== 'win32')('verified connected-account selection', () => {
  it.each([
    {
      provider: 'linear' as const,
      method: 'linear.selectWorkspace',
      field: 'workspaceId',
      selected: 'selectedWorkspaceId'
    },
    {
      provider: 'jira' as const,
      method: 'jira.selectSite',
      field: 'siteId',
      selected: 'selectedSiteId'
    }
  ])(
    'selects a named $provider account from the existing registry',
    async ({ provider, method, field, selected }) => {
      const read = await registry(provider)
      const { rig } = await scenario()
      try {
        await ownerChat(rig)
        const result = await localCall(method, { [field]: 'second-account' })
        expect(result, JSON.stringify(result)).toMatchObject({ ok: true })
        expect(await read()).toMatchObject({ [selected]: 'second-account' })
        expect(readAsks()).toHaveLength(0)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({ actor: assistant.id, command: method, result: 'succeeded' })
        )
      } finally {
        await rig.dispose()
      }
    }
  )

  it('rejects account expansion and unavailable selections from a task grant', async () => {
    const read = await registry('linear')
    const { rig, delivered } = await scenario()
    try {
      await ownerChat(rig)
      expect(
        await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          type: 'handoff',
          subject: 'Select one connected workspace',
          delegation: [
            { action: 'linear.selectWorkspace', args: { workspaceId: 'second-account' } }
          ]
        })
      ).toMatchObject({ ok: true })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      for (const workspaceId of ['all', 'first-account', 'missing-account']) {
        expect(await localCall('linear.selectWorkspace', { workspaceId }, FOREMAN)).toMatchObject({
          ok: false
        })
      }
      expect(await read()).toMatchObject({ selectedWorkspaceId: 'first-account' })
      expect(
        await localCall('linear.selectWorkspace', { workspaceId: 'second-account' }, FOREMAN)
      ).toMatchObject({ ok: true })
      expect(await read()).toMatchObject({ selectedWorkspaceId: 'second-account' })
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: recipient.id,
          grantId: expect.any(String),
          command: 'linear.selectWorkspace',
          result: 'succeeded'
        })
      )
    } finally {
      await rig.dispose()
    }
  })

  it('writes the exact delegated Jira comment under the named existing account', async () => {
    await registry('jira')
    const { rig, delivered } = await scenario()
    const requests: { url: string; body: unknown }[] = []
    setMainHttpClient({
      proxySession: () => null,
      fetch: async (url, init) => {
        expect(init?.method).toBe('POST')
        expect(init?.redirect).toBe('error')
        requests.push({ url, body: JSON.parse(String(init?.body)) })
        return Response.json({ id: 'provider-comment-id' })
      }
    })
    try {
      await ownerChat(rig)
      const args = {
        key: '24011',
        siteId: 'first-account',
        expectedAccountId: 'first-account',
        body: 'One issue comment'
      }
      expect(
        await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          type: 'handoff',
          subject: 'Comment once on one issue',
          delegation: [{ action: 'jira.addIssueComment', args }]
        })
      ).toMatchObject({ ok: true })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      expect(
        await localCall(
          'jira.addIssueComment',
          { ...args, expectedAccountId: 'another-account' },
          FOREMAN
        )
      ).toMatchObject({ ok: false })
      const result = await localCall('jira.addIssueComment', args, FOREMAN)
      expect(result, JSON.stringify(result)).toMatchObject({
        ok: true,
        result: { ok: true, id: 'provider-comment-id' }
      })
      expect(await localCall('jira.addIssueComment', args, FOREMAN)).toMatchObject({ ok: false })
      expect(requests).toEqual([
        {
          url: 'https://first-account.example.test/rest/api/3/issue/24011/comment',
          body: {
            body: {
              type: 'doc',
              version: 1,
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'One issue comment' }] }
              ]
            }
          }
        }
      ])
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: recipient.id,
          grantId: expect.any(String),
          command: 'jira.addIssueComment',
          result: 'succeeded'
        })
      )
      expect(readAsks()).toHaveLength(0)
    } finally {
      await rig.dispose()
    }
  })

  it('posts a Linear comment only for the named API-key revision and issue', async () => {
    const workspaceId = 'de6606b7-e259-4ff2-9dbe-f60dfc8a5771'
    const issueId = '9a83b4f8-9387-4899-bc23-e29f5dca92d0'
    await registry('linear', [workspaceId])
    const { rig } = await scenario()
    const operations: unknown[] = []
    vi.stubGlobal('fetch', async (input: string | Request, init?: RequestInit) => {
      const request = typeof input === 'string' ? new Request(input, init) : input
      expect(request.url).toBe('https://api.linear.app/graphql')
      const call: unknown = await request.json()
      operations.push(call)
      return Response.json({
        data: { commentCreate: { success: true, comment: { id: 'fixture-comment' } } }
      })
    })
    try {
      await ownerChat(rig)
      const result = await localCall('linear.addIssueComment', {
        workspaceId,
        issueId,
        expectedCredentialRevision: 3,
        body: 'One Linear comment'
      })
      expect(result, JSON.stringify(result)).toMatchObject({
        ok: true,
        result: { ok: true, id: 'fixture-comment' }
      })
      expect(operations).toMatchObject([
        { variables: { input: { issueId, body: 'One Linear comment' } } }
      ])
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: assistant.id,
          command: 'linear.addIssueComment',
          result: 'succeeded'
        })
      )
      expect(readAsks()).toHaveLength(0)
    } finally {
      await rig.dispose()
    }
  })
})
