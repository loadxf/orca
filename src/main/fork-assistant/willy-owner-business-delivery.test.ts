import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { isPathInsideOrEqual } from '../../shared/file-access/cross-platform-path'
import { botHomeFolder } from '../bots/bot-home'
import { BotItemsStore } from '../bots/bot-items-store'
import type { BotItemsRemote } from '../bots/bot-items-ops'
import * as ui from '../ipc/ui'
import { getRuntimeDesktopSurface } from '../runtime/construction/runtime-desktop-surface'
import { deferred } from '../runtime/rpc/methods/orchestration/worker/release/worker-release.test-fixture'
import { call, FOREMAN, profile, runtime, WILLY } from './assistant-owner-chat-rpc.test-fixture'
import { assistantAskIpc } from './assistant-owner-chat-rpc.test-fixture'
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

it.skipIf(process.platform !== 'win32')(
  'applies only the named skill through a delegated owner comment',
  async () => {
    const { rig, delivered } = await scenario()
    try {
      const input = await comment()
      await delivered(WILLY, input.mailbox)
      const home = botHomeFolder(recipient)
      expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
      await mkdir(home, { recursive: true })
      const propose = (session: string, skill: string) =>
        localCall(
          'bots.fork.proposeSkill',
          { botId: recipient.id, skill, content: 'Isolated task' },
          session
        )
      expect(await propose(FOREMAN, 'focused')).toMatchObject({ ok: false })
      const sent = await localCall('orchestration.send', {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Write one skill',
        delegation: [{ action: 'bot.writeSkill', botId: recipient.id, skill: 'focused' }]
      })
      expect(sent).toMatchObject({ ok: true, result: { ownerGrantId: expect.any(String) } })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      expect(await propose(FOREMAN, 'different')).toMatchObject({ ok: false })
      expect(await propose(CODER, 'focused')).toMatchObject({ ok: false })
      expect(await propose(FOREMAN, 'focused')).toMatchObject({ ok: true })
      expect(await propose(FOREMAN, 'focused')).toMatchObject({ ok: false })
      expect(await readFile(join(home, 'skills', 'focused', 'SKILL.md'), 'utf8')).toBe(
        'Isolated task\n'
      )
      expect(
        readWillyAudit().find(
          (entry) => entry.command === 'bots.fork.proposeSkill' && entry.result === 'succeeded'
        )
      ).toMatchObject({
        request: createHash('sha256').update(input.root).digest('hex'),
        actor: recipient.id,
        grantId: expect.any(String)
      })
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'rejects a revoked computer grant even after the renderer confirms the target',
  async () => {
    const { rig, delivered } = await scenario()
    try {
      await ownerChat(rig)
      const sent = await localCall('orchestration.send', {
        from: formatOrcaSessionAddress(WILLY),
        to: 'bot:Foreman',
        chat: FOREMAN,
        type: 'handoff',
        subject: 'Pause the named bot in Orca settings',
        delegation: [{ action: 'computer.bot', botId: assistant.id, control: 'pause' }]
      })
      expect(sent).toMatchObject({ ok: true, result: { ownerGrantId: expect.any(String) } })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      vi.spyOn(ui, 'getTrustedUIRendererWindow').mockReturnValue(
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the window id crosses this fixture edge.
        { id: 42 } as ReturnType<typeof ui.getTrustedUIRendererWindow>
      )
      const reachedRenderer = deferred<void>()
      const reply = deferred<{ requestId: string; selectedBotId: string }>()
      const select = vi
        .spyOn(getRuntimeDesktopSurface(), 'requestRenderer')
        .mockImplementation(() => {
          reachedRenderer.resolve()
          return reply.promise
        })
      const params = { botId: assistant.id, version: assistant.updatedAt, action: 'pause' }
      expect(
        await localCall('computer.orcaBot', { ...params, botId: recipient.id }, FOREMAN)
      ).toMatchObject({ ok: false })
      expect(
        await localCall('computer.orcaBot', { ...params, action: 'resume' }, FOREMAN)
      ).toMatchObject({ ok: false })
      expect(select).not.toHaveBeenCalled()
      const update = vi.spyOn(runtime.bots, 'update')
      const pending = localCall('computer.orcaBot', params, FOREMAN)
      await reachedRenderer.promise
      const owner = assistantAskIpc()
      expect(await owner('willyDelegation', true, false)).toMatchObject({
        enabled: false,
        grants: []
      })
      reply.resolve({ requestId: 'fixture', selectedBotId: assistant.id })
      expect(await pending).toMatchObject({ ok: false, error: { message: /authority_expired/ } })
      expect(update).not.toHaveBeenCalled()
      expect(readWillyAudit().find(({ command }) => command === 'computer.orcaBot')).toMatchObject({
        actor: recipient.id,
        grantId: expect.any(String),
        result: 'failed'
      })
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'records a delegated item status under the actual recipient and refuses an owner comment',
  async () => {
    const { rig, delivered } = await scenario()
    const items = BotItemsStore.open(':memory:')
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: this test uses the same synchronous store methods behind the asynchronous RPC methods.
      vi.spyOn(runtime.botItems, 'store').mockReturnValue(items as unknown as BotItemsRemote)
      vi.spyOn(runtime.botItems, 'sendOwedMail').mockResolvedValue()
      vi.spyOn(runtime.botItems, 'changed').mockImplementation(() => {})
      const { uid } = items.add(
        {
          ownerBotId: assistant.id,
          chatId: WILLY,
          source: { kind: 'home', title: null },
          title: 'Task status fixture',
          status: 'working',
          links: []
        },
        { kind: 'bot', botId: assistant.id, chatId: WILLY }
      )
      await ownerChat(rig)
      const change = (status: string, comment?: string) =>
        localCall('bots.items.owner.status', { items: [uid], status, comment }, FOREMAN)
      expect(await change('done')).toMatchObject({ ok: false })
      expect(
        await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          type: 'handoff',
          subject: 'Mark this one item done',
          delegation: [{ action: 'item.status', uid, status: 'done' }]
        })
      ).toMatchObject({ ok: true })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      expect(await change('canceled')).toMatchObject({ ok: false })
      expect(await change('done', 'An owner comment')).toMatchObject({ ok: false })
      expect(await change('done')).toMatchObject({ ok: true })
      expect(items.get(uid)?.status).toBe('done')
      expect(items.events(uid, 0, 20).at(-1)).toMatchObject({
        kind: 'status',
        actor: { kind: 'bot', botId: recipient.id, chatId: FOREMAN }
      })
      expect(
        await localCall(
          'bots.items.owner.comment',
          { item: uid, text: 'From a delegated bot' },
          FOREMAN
        )
      ).toMatchObject({ ok: false })
    } finally {
      items.dispose()
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'applies a bot-attributed computer action only after the exact renderer target is selected',
  async () => {
    const { rig } = await scenario()
    try {
      vi.mocked(profile.getBots).mockRestore()
      vi.mocked(runtime.bots.list).mockRestore()
      profile.saveBot(assistant)
      profile.saveBot(recipient)
      // The desktop edge only echoes the selected bot. Owner proof still enters through real IPC.
      vi.spyOn(ui, 'getTrustedUIRendererWindow').mockReturnValue(
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the broker needs only the window id.
        { id: 42 } as ReturnType<typeof ui.getTrustedUIRendererWindow>
      )
      const surface = getRuntimeDesktopSurface()
      const wrongTarget = {
        requestId: 'fixture',
        selectedBotId: assistant.id
      }
      const select = vi.spyOn(surface, 'requestRenderer').mockResolvedValue(wrongTarget)
      const params = { botId: recipient.id, action: 'pause', version: recipient.updatedAt }
      expect(await localCall('computer.orcaBot', params, FOREMAN)).toMatchObject({ ok: false })
      expect(
        await call('computer.orcaBot', params, WILLY, {
          kind: 'paired-device',
          deviceId: 'owners-phone'
        })
      ).toMatchObject({ ok: false })
      expect(select).not.toHaveBeenCalled()
      await ownerChat(rig)
      expect(await localCall('computer.orcaBots', undefined)).toMatchObject({
        ok: true,
        result: { bots: expect.arrayContaining([expect.objectContaining({ id: recipient.id })]) }
      })
      expect(await localCall('computer.orcaBot', params)).toMatchObject({
        ok: false,
        error: { message: /could not select/ }
      })
      expect(
        await localCall('computer.orcaBot', { ...params, version: recipient.updatedAt + 1 })
      ).toMatchObject({ ok: false, error: { message: /settings changed/ } })
      expect(profile.getBots().find(({ id }) => id === recipient.id)?.paused).toBe(false)
      const correctTarget = { requestId: 'fixture', selectedBotId: recipient.id }
      select.mockResolvedValue(correctTarget)
      expect(await localCall('computer.orcaBot', params)).toMatchObject({
        ok: true,
        result: { selected: true, bot: { id: recipient.id, paused: true } }
      })
      expect(profile.getBots().find(({ id }) => id === recipient.id)?.paused).toBe(true)
      expect(select.mock.calls.at(-1)?.[1].payload).toEqual({
        botId: recipient.id,
        actor: { id: assistant.id, name: 'Willy' }
      })
      expect(readWillyAudit().filter((entry) => entry.command === 'computer.orcaBot')).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ actor: assistant.id, grantId: null, result: 'failed' }),
          expect.objectContaining({ actor: assistant.id, grantId: null, result: 'succeeded' })
        ])
      )
    } finally {
      await rig.dispose()
    }
  }
)

it.skipIf(process.platform !== 'win32')(
  'updates a local project group without granting access to a paired group',
  async () => {
    const { rig } = await scenario()
    try {
      const local = profile.createProjectGroup({
        name: 'Local',
        parentPath: null,
        createdFrom: 'manual'
      })
      const remote = profile.createProjectGroup({
        name: 'Remote',
        parentPath: '/fixture',
        connectionId: 'fixture-ssh',
        createdFrom: 'folder-scan'
      })
      await ownerChat(rig)
      const rename = (groupId: string) =>
        localCall('projectGroup.update', { groupId, updates: { name: 'Renamed' } })
      expect(await rename(remote.id)).toMatchObject({ ok: false })
      expect(await rename(local.id)).toMatchObject({
        ok: true,
        result: { group: { name: 'Renamed' } }
      })
      expect(profile.getProjectGroups().find(({ id }) => id === remote.id)?.name).toBe('Remote')
      expect(profile.getProjectGroups().find(({ id }) => id === local.id)?.name).toBe('Renamed')
      expect(readWillyAudit().filter(({ command }) => command === 'projectGroup.update')).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ actor: assistant.id, result: 'failed' }),
          expect.objectContaining({ actor: assistant.id, result: 'succeeded' })
        ])
      )
    } finally {
      await rig.dispose()
    }
  }
)
