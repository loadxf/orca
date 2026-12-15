import { createHash, randomUUID } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import { ensureActiveOrcaProfile } from '../orca-profiles/profile-index-store'
import { linkOrcaProfileToCloud } from '../orca-profiles/cloud-auth/profile-cloud-index'
import { loadForkStore } from '../fork-store/fork-store'
import { runtimeTidyUpRunner } from '../bots/bot-memory-tidy-up-runtime'
import { OrcaAccountService } from '../orca-profiles/orca-account-service'
import { installOrcaServerSignIn, OrcaServerSignIn } from '../orca-profiles/orca-server-sign-in'
import { instanceOf } from '../runtime/rpc/methods/bots-composio'
import {
  assistantAskIpc,
  call,
  FOREMAN,
  runtime,
  WILLY
} from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import {
  assistant,
  CODER,
  ownerChat,
  recipient,
  scenario
} from './willy-owner-delivery.test-fixture'
import { readWillyAudit } from './willy-owner-authority'
import { localCall, rendererCall } from './willy-owner-rpc-ingress.test-fixture'
import { willyEffectDigest } from './willy-effect-digest'

const image = Buffer.from('fixture image')
const contentSha256 = createHash('sha256').update(image).digest('hex')
const uploadTarget = { kind: 'slug', owner: 'fixture', repo: 'example' }
const uploadArgs = {
  target: uploadTarget,
  fileName: 'fixture.png',
  contentType: 'image/png',
  contentSha256
}

async function stage(sessionId: string, bytes = image) {
  const text = bytes.toString('base64')
  const response = await localCall(
    'clipboard.startImageUpload',
    { expectedBase64Length: text.length },
    sessionId
  )
  const { uploadId } = z.object({ uploadId: z.uuid() }).parse(response.ok && response.result)
  expect(
    await localCall(
      'clipboard.appendImageUploadChunk',
      { uploadId, contentBase64: text, offset: 0 },
      sessionId
    )
  ).toMatchObject({ ok: true })
  return uploadId
}

async function grant(method: string, args: unknown) {
  const response = await localCall('orchestration.send', {
    from: formatOrcaSessionAddress(WILLY),
    to: 'bot:Foreman',
    chat: FOREMAN,
    type: 'handoff',
    subject: 'Run one named operation',
    delegation: [{ action: 'business.effect', method, digest: willyEffectDigest(method, args) }]
  })
  return z.object({ ownerGrantId: z.uuid() }).parse(response.ok && response.result).ownerGrantId
}

afterEach(() => installOrcaServerSignIn(null))

it.skipIf(process.platform !== 'win32')(
  'claims the exact staged image once from the scoped bot and provider launch',
  async () => {
    const { rig, delivered } = await scenario()
    try {
      const effect = vi
        .spyOn(runtime, 'uploadGitHubAttachment')
        .mockResolvedValue({ url: 'https://github.example.test/user-attachments/fixture' })
      await ownerChat(rig)
      const id = await grant('github.uploadAttachment', uploadArgs)
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      const theirs = await stage(FOREMAN)
      const wrong = await stage(WILLY)
      expect(
        await localCall('clipboard.abortImageUpload', { uploadId: theirs }, WILLY)
      ).toMatchObject({ ok: false })
      expect(
        await localCall(
          'github.uploadAttachment',
          { ...uploadArgs, fileName: 'changed.png', uploadId: theirs },
          FOREMAN
        )
      ).toMatchObject({ ok: false })
      expect(
        await localCall('github.uploadAttachment', { ...uploadArgs, uploadId: wrong }, CODER)
      ).toMatchObject({ ok: false })
      expect(effect).not.toHaveBeenCalled()
      expect(
        await localCall('github.uploadAttachment', { ...uploadArgs, uploadId: theirs }, FOREMAN)
      ).toMatchObject({ ok: true })
      expect(effect).toHaveBeenCalledTimes(1)
      expect(effect.mock.calls[0]?.[1]).toEqual(image)
      expect(
        await localCall('github.uploadAttachment', { ...uploadArgs, uploadId: theirs }, FOREMAN)
      ).toMatchObject({ ok: false })
      expect(readAsks()).toHaveLength(0)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          command: 'github.uploadAttachment',
          grantId: id,
          actor: recipient.id,
          result: 'succeeded'
        })
      )
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')('uploads the staged digest on a direct turn', async () => {
  const { rig } = await scenario()
  try {
    const effect = vi
      .spyOn(runtime, 'uploadGitHubAttachment')
      .mockResolvedValue({ url: 'https://github.example.test/user-attachments/fixture' })
    await ownerChat(rig)
    const uploadId = await stage(WILLY)
    expect(await localCall('github.uploadAttachment', { ...uploadArgs, uploadId })).toMatchObject({
      ok: true
    })
    expect(effect).toHaveBeenCalledTimes(1)
    expect(readWillyAudit()).toContainEqual(
      expect.objectContaining({
        actor: assistant.id,
        grantId: null,
        command: 'github.uploadAttachment',
        result: 'succeeded'
      })
    )
  } finally {
    await rig.dispose()
  }
})

it.skipIf(process.platform !== 'win32')(
  'refuses altered staged bytes before calling GitHub',
  async () => {
    const { rig } = await scenario()
    try {
      const effect = vi.spyOn(runtime, 'uploadGitHubAttachment').mockResolvedValue({
        url: 'https://github.example.test/user-attachments/fixture'
      })
      await ownerChat(rig)
      const uploadId = await stage(WILLY, Buffer.from('different fixture image'))
      const result = await localCall('github.uploadAttachment', { ...uploadArgs, uploadId })
      expect(result).toMatchObject({ ok: false })
      expect(effect).not.toHaveBeenCalled()
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          actor: assistant.id,
          grantId: null,
          command: 'github.uploadAttachment',
          result: 'failed'
        })
      )
    } finally {
      await rig.dispose()
    }
  }
)

const project = 'a'.repeat(16)
const composioCases = [
  'bots.composio.add',
  'bots.composio.removeKey',
  'bots.composio.declineKey'
] as const

it.skipIf(process.platform !== 'win32')(
  'accepts a genuine local Composio key without applying a revoked tool grant',
  async () => {
    const { rig, delivered } = await scenario()
    try {
      const { bots, setup } = instanceOf(runtime)
      vi.spyOn(bots, 'keyState').mockResolvedValue('none')
      const add = vi.spyOn(bots, 'ensureTool').mockResolvedValue('fixture-session')
      const saveKey = vi.spyOn(bots, 'setKey').mockResolvedValue(undefined)
      await ownerChat(rig)
      const args = { botId: recipient.id }
      const id = await grant('bots.composio.add', args)
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      expect(await localCall('bots.composio.add', args, FOREMAN)).toMatchObject({
        ok: true,
        result: { added: false, state: 'pending' }
      })
      expect(add).not.toHaveBeenCalled()
      expect(readAsks()).toHaveLength(0)
      const promptId = setup.credentialPrompt(recipient.id)
      expect(promptId).toEqual(expect.any(String))
      const credential = 'synthetic-credential-input'
      expect(
        await rendererCall(
          'bots.composio.setKey',
          { ...args, promptId: randomUUID(), key: credential },
          true
        )
      ).toMatchObject({ ok: true })
      expect(saveKey).toHaveBeenCalledOnce()
      expect(add).not.toHaveBeenCalled()
      await assistantAskIpc()('willyDelegation', true, id)
      await rendererCall('bots.composio.setKey', { ...args, promptId, key: credential }, true)
      expect(saveKey).toHaveBeenCalledTimes(2)
      expect(add).not.toHaveBeenCalled()
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          command: 'bots.composio.add',
          grantId: id,
          actor: recipient.id,
          result: 'failed'
        })
      )
      expect(JSON.stringify(readWillyAudit())).not.toContain(credential)
    } finally {
      await rig.dispose()
    }
  }
)

it
  .skipIf(process.platform !== 'win32')
  .each(
    composioCases.flatMap((method) => [
      { method, variant: 'direct' },
      { method, variant: 'grant' },
      { method, variant: 'revoked' },
      ...(method === 'bots.composio.declineKey' ? [{ method, variant: 'stale' }] : [])
    ])
  )(
  'dispatches the existing $method route with $variant authority and a concrete target',
  async ({ method, variant }) => {
    const { rig, delivered } = await scenario()
    try {
      const { bots, setup } = instanceOf(runtime)
      vi.spyOn(bots, 'project').mockResolvedValue(project)
      vi.spyOn(bots, 'keyState').mockResolvedValue(
        method === 'bots.composio.declineKey' ? 'none' : 'ok'
      )
      const add = vi.spyOn(bots, 'ensureTool').mockResolvedValue('fixture-session')
      const remove = vi.spyOn(bots, 'removeKey').mockImplementation(async (check) => check?.())
      const decline = vi.spyOn(setup, 'keyDeclined')
      if (method === 'bots.composio.declineKey') {
        await setup.card(recipient.id)
      }
      const operation =
        method === 'bots.composio.add'
          ? add
          : method === 'bots.composio.removeKey'
            ? remove
            : decline
      const params =
        method === 'bots.composio.removeKey'
          ? { project, alsoEvents: false }
          : method === 'bots.composio.declineKey'
            ? { botId: recipient.id, promptId: setup.credentialPrompt(recipient.id) }
            : { botId: recipient.id }
      expect(
        await call(method, params, WILLY, {
          kind: 'paired-device',
          deviceId: 'fixture-phone',
          agent: true
        })
      ).toMatchObject({ ok: true, result: { heldForOwner: expect.any(Object) } })
      await ownerChat(rig)
      let id: string | null = null
      let actor = WILLY
      if (variant !== 'direct') {
        id = await grant(method, params)
        await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        actor = FOREMAN
        const wrong =
          method === 'bots.composio.removeKey'
            ? { ...params, project: 'b'.repeat(16) }
            : { botId: assistant.id }
        expect(await localCall(method, wrong, actor)).toMatchObject({ ok: false })
        expect(operation).not.toHaveBeenCalled()
        if (variant === 'revoked') {
          await assistantAskIpc()('willyDelegation', true, id)
          expect(await localCall(method, params, actor)).toMatchObject({ ok: false })
          expect(operation).not.toHaveBeenCalled()
          return
        }
        if (variant === 'stale') {
          await setup.card(recipient.id, { slug: 'synthetic-app', name: 'Synthetic' })
          expect(await localCall(method, params, actor)).toMatchObject({ ok: false })
          expect(setup.credentialPrompt(recipient.id)).toEqual(expect.any(String))
          return
        }
      }
      expect(await localCall(method, params, actor)).toMatchObject({
        ok: true,
        result: expect.not.objectContaining({ heldForOwner: expect.anything() })
      })
      expect(operation).toHaveBeenCalledTimes(1)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          command: method,
          grantId: id,
          actor: actor === WILLY ? assistant.id : recipient.id,
          result: 'succeeded'
        })
      )
      expect(JSON.stringify(readWillyAudit())).not.toContain(project)
      expect(readAsks()).toHaveLength(1)
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32').each(['direct', 'grant', 'revoked', 'wrong-profile'])(
  'checks exact profile and lifecycle through the sign-out handler (%s)',
  async (variant) => {
    const { rig, delivered } = await scenario()
    try {
      const account = new OrcaAccountService({
        userDataPath: getProfileUserDataPath,
        openBrowser: async () => {
          throw new Error('No browser in the sign-out fixture.')
        }
      })
      const effect = vi.spyOn(account, 'signOut')
      const { profile } = ensureActiveOrcaProfile(getProfileUserDataPath())
      const fixtureLink = {
        userId: 'fixture-owner',
        cloudProfileId: 'fixture-cloud-profile',
        email: 'fixture-owner@example.test',
        linkedAt: 1
      }
      linkOrcaProfileToCloud(profile.id, fixtureLink, getProfileUserDataPath())
      installOrcaServerSignIn(new OrcaServerSignIn({ account }))
      await ownerChat(rig)
      const args = { profileId: profile.id }
      if (variant === 'wrong-profile') {
        expect(
          await localCall('orcaAccount.signOut', { profileId: `${profile.id}-wrong` })
        ).toMatchObject({ ok: false })
        expect(ensureActiveOrcaProfile(getProfileUserDataPath()).profile.cloud).toEqual(fixtureLink)
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({
            command: 'orcaAccount.signOut',
            actor: assistant.id,
            grantId: null,
            result: 'failed'
          })
        )
        return
      }
      let id: string | null = null
      let actor = WILLY
      if (variant !== 'direct') {
        id = await grant('orcaAccount.signOut', args)
        await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        actor = FOREMAN
        expect(
          await localCall('orcaAccount.signOut', { profileId: `${profile.id}-wrong` }, actor)
        ).toMatchObject({ ok: false })
        if (variant === 'revoked') {
          await assistantAskIpc()('willyDelegation', true, id)
          expect(await localCall('orcaAccount.signOut', args, actor)).toMatchObject({ ok: false })
          expect(effect).not.toHaveBeenCalled()
          expect(ensureActiveOrcaProfile(getProfileUserDataPath()).profile.cloud).toEqual(
            fixtureLink
          )
          return
        }
      }
      expect(await localCall('orcaAccount.signOut', args, actor)).toMatchObject({ ok: true })
      expect(effect).toHaveBeenCalledTimes(1)
      expect(ensureActiveOrcaProfile(getProfileUserDataPath()).profile.cloud).toBeUndefined()
      const reloaded = await loadForkStore('assistant-owner-rpc-fixture')
      expect(reloaded.list('assistant.ownerAction').map(({ value }) => value)).toContainEqual(
        expect.objectContaining({
          command: 'orcaAccount.signOut',
          grantId: id,
          actor: actor === WILLY ? assistant.id : recipient.id,
          result: 'succeeded'
        })
      )
      expect(readAsks()).toHaveLength(0)
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32').each(['direct', 'grant'])(
  'queues one Tidy-up and records its %s result only after completion',
  async (variant) => {
    const { rig, delivered } = await scenario()
    try {
      const completion = Promise.withResolvers<boolean>()
      const runner = runtimeTidyUpRunner(runtime)
      const enqueue = vi
        .spyOn(runner, 'tidyNow')
        .mockReturnValue({ started: true, completion: completion.promise })
      const args = { botId: recipient.id }
      await ownerChat(rig)
      let actor = WILLY
      let id: string | null = null
      if (variant === 'grant') {
        id = await grant('bots.tidyUp.now', args)
        await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
        actor = FOREMAN
        expect(await localCall('bots.tidyUp.now', { botId: assistant.id }, actor)).toMatchObject({
          ok: false
        })
      }
      expect(await localCall('bots.tidyUp.now', args, actor)).toMatchObject({
        ok: true,
        result: { started: true, state: 'pending' }
      })
      expect(enqueue).toHaveBeenCalledTimes(1)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({ command: 'bots.tidyUp.now', grantId: id, result: 'pending' })
      )
      completion.resolve(true)
      await vi.waitFor(() =>
        expect(readWillyAudit()).toContainEqual(
          expect.objectContaining({ command: 'bots.tidyUp.now', grantId: id, result: 'succeeded' })
        )
      )
    } finally {
      await rig.dispose()
    }
  }
)
