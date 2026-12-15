import { createHash, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { isPathInsideOrEqual } from '../../shared/file-access/cross-platform-path'
import { ArtifactCloudService } from '../artifacts/artifact-cloud-service'
import {
  getArtifactShareRecord,
  saveArtifactShareRecord
} from '../artifacts/artifact-share-record-store'
import { signInCloudSession } from '../orca-profiles/cloud-session/profile-cloud-session-owner'
import { ensureActiveOrcaProfile, writeProfileIndex } from '../orca-profiles/profile-index-store'
import { getOrcaProfileIndexPath } from '../orca-profiles/profile-storage-paths'
import { testState } from '../persistence/persistence-test-harness'
import { FOREMAN, WILLY, runtime } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import {
  assistant,
  comment,
  ownerChat,
  recipient,
  scenario
} from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const expectedAccount = {
  profileId: 'fixture-cloud-profile',
  organizationId: 'fixture-organization'
}
const sourceKey = 'isolated-report.md'
const body = 'Exact report bytes for the fixture'
const slug = 'synthetic-slug'
const issuedAt = Date.UTC(2026, 0, 1)
const expiresAt = Date.UTC(2099, 0, 1)
const write = {
  expectedAccount,
  sourceKey,
  content: body,
  contentType: 'text/markdown',
  fileName: 'isolated-report.md'
}
const origin = 'http://127.0.0.1:27917'
const fixture = { access: randomUUID(), refresh: randomUUID(), edit: randomUUID() }

function cloud() {
  const dir = testState.dir
  expect(isPathInsideOrEqual(tmpdir(), dir)).toBe(true)
  const active = ensureActiveOrcaProfile(dir)
  const link = {
    cloudProfileId: expectedAccount.profileId,
    activeOrgId: expectedAccount.organizationId,
    userId: 'fixture-user',
    email: 'fixture@example.test',
    linkedAt: issuedAt
  }
  const enroll = (activeOrgId: string) =>
    writeProfileIndex(getOrcaProfileIndexPath(dir), {
      ...active.index,
      profiles: active.index.profiles.map((profile) =>
        profile.id === active.profile.id
          ? { ...profile, kind: 'cloud-linked', cloud: { ...link, activeOrgId } }
          : profile
      )
    })
  enroll(link.activeOrgId)
  signInCloudSession(active.profile.id, dir, {
    accessToken: fixture.access,
    refreshToken: fixture.refresh,
    expiresAt,
    cloud: link,
    capabilities: { flags: {}, refreshedAt: issuedAt }
  })
  vi.stubEnv('ORCA_CLOUD_API_URL', origin)
  vi.stubEnv('ORCA_CLOUD_CLIENT_ID', 'fixture-client')
  vi.stubEnv('ORCA_ARTIFACTS_API_URL', origin)
  runtime.setArtifactService(new ArtifactCloudService(dir, () => true))
  const calls: string[] = []
  const fake = { calls, status: 200, enroll }
  const http: typeof fetch = async (url, init) => {
    const path = new URL(String(url))
    if (path.origin !== origin || !path.pathname.startsWith('/v1/artifacts')) {
      throw new Error('Unexpected fixture cloud request')
    }
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${fixture.access}`)
    calls.push(`${init?.method} ${path.pathname}`)
    if (fake.status !== 200) {
      return Response.json({ code: 'synthetic-private-error' }, { status: fake.status })
    }
    const date = new Date(issuedAt).toISOString()
    return init?.method === 'DELETE'
      ? new Response(null, { status: 204 })
      : Response.json({
          artifact: { slug, expiresAt: new Date(expiresAt).toISOString(), updatedAt: date },
          shareUrl: `${origin}/${slug}`,
          editToken: fixture.edit
        })
  }
  vi.stubGlobal('fetch', http)
  return fake
}

async function existingShare() {
  const { profile } = ensureActiveOrcaProfile(testState.dir)
  const scope = {
    cloudUserId: 'fixture-user',
    cloudProfileId: expectedAccount.profileId,
    cloudOrganizationId: expectedAccount.organizationId,
    apiOrigin: origin
  }
  await saveArtifactShareRecord(
    profile.id,
    testState.dir,
    sourceKey,
    {
      ...scope,
      slug,
      editToken: fixture.edit,
      shareUrl: `${origin}/${slug}`,
      expiresAt: new Date(expiresAt).toISOString()
    },
    () => {}
  )
  return () => getArtifactShareRecord(profile.id, testState.dir, sourceKey, scope)
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe.skipIf(process.platform !== 'win32')('verified artifact publishing', () => {
  it.each(['artifacts.share', 'artifacts.publish'])(
    'creates only the named artifact through %s',
    async (method) => {
      const fake = cloud()
      const { rig } = await scenario()
      try {
        await ownerChat(rig)
        const result = await localCall(method, write)
        expect(result, JSON.stringify(result)).toMatchObject({ ok: true, result: { status: 'ok' } })
        expect(fake.calls).toEqual(['POST /v1/artifacts'])
        expect(readAsks()).toHaveLength(0)
        const audit = readWillyAudit()
        expect(audit).toContainEqual(
          expect.objectContaining({ actor: assistant.id, command: method, result: 'succeeded' })
        )
        for (const value of [body, sourceKey, ...Object.values(fixture)]) {
          expect(JSON.stringify(audit)).not.toContain(value)
        }
      } finally {
        await rig.dispose()
      }
    }
  )

  it('refuses changed artifact bytes or account before performing a delegated publish', async () => {
    const fake = cloud()
    const { rig, delivered } = await scenario()
    try {
      const root = await comment()
      await delivered(WILLY, root.mailbox)
      const { content, ...metadata } = write
      const sent = await localCall('orchestration.send', {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Publish the exact report',
        delegation: [
          {
            action: 'artifacts.share',
            args: { ...metadata, contentSha256: createHash('sha256').update(content).digest('hex') }
          }
        ]
      })
      expect(sent).toMatchObject({ ok: true })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      expect(
        await localCall('artifacts.share', { ...write, content: `${body} changed` }, FOREMAN)
      ).toMatchObject({ ok: false })
      expect(fake.calls).toHaveLength(0)
      fake.enroll('switched-organization')
      expect(await localCall('artifacts.share', write, FOREMAN)).toMatchObject({ ok: false })
      expect(fake.calls).toHaveLength(0)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: recipient.id,
          grantId: expect.any(String),
          request: createHash('sha256').update(root.root).digest('hex'),
          command: 'artifacts.share',
          result: 'failed'
        })
      )
    } finally {
      await rig.dispose()
    }
  })

  it('deletes only the pinned slug and records a provider rejection without exposing it in audit', async () => {
    const fake = cloud()
    const { rig } = await scenario()
    try {
      const currentShare = await existingShare()
      await ownerChat(rig)
      fake.status = 403
      expect(await localCall('artifacts.delete', { id: slug, expectedAccount })).toMatchObject({
        ok: false
      })

      expect(fake.calls).toEqual([`DELETE /v1/artifacts/${slug}`])
      expect(await currentShare()).toMatchObject({ slug })
      expect(readAsks()).toHaveLength(0)
      const audit = readWillyAudit()
      expect(audit).toContainEqual(
        expect.objectContaining({
          actor: assistant.id,
          command: 'artifacts.delete',
          result: 'failed'
        })
      )
      expect(JSON.stringify(audit)).not.toContain('synthetic-private-error')
    } finally {
      await rig.dispose()
    }
  })

  it('unshares the immutable local link only when its slug is still current', async () => {
    const fake = cloud()
    const { rig } = await scenario()
    try {
      const currentShare = await existingShare()
      await ownerChat(rig)
      const result = await localCall('artifacts.unshare', {
        expectedAccount,
        sourceKey,
        expectedSlug: slug
      })
      expect(result, JSON.stringify(result)).toMatchObject({
        ok: true,
        result: { status: 'ok' }
      })
      expect(fake.calls).toEqual([`DELETE /v1/artifacts/${slug}`])
      expect(await currentShare()).toBeNull()
      expect(readAsks()).toHaveLength(0)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: assistant.id,
          command: 'artifacts.unshare',
          result: 'succeeded'
        })
      )
    } finally {
      await rig.dispose()
    }
  })

  it('keeps a local share when the expected slug no longer matches', async () => {
    const fake = cloud()
    const { rig } = await scenario()
    try {
      const currentShare = await existingShare()
      await ownerChat(rig)
      expect(
        await localCall('artifacts.unshare', {
          expectedAccount,
          sourceKey,
          expectedSlug: 'old-slug'
        })
      ).toMatchObject({ ok: false })
      expect(await currentShare()).toMatchObject({ slug })
      expect(fake.calls).toHaveLength(0)
    } finally {
      await rig.dispose()
    }
  })
})
