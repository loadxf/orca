import { z } from 'zod'
import type { IpcMainInvokeEvent } from 'electron'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { FileWriteResult } from '../../../shared/file-write/file-write-disk-precondition'
import {
  canonicalBotHome,
  establishApprovedBotSouls,
  readBotSoulView,
  saveApprovedBotSoul,
  soulRequestHash
} from '../../bots/bot-approved-soul'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import { isTrustedUIRenderer } from '../ui'
import { loadedForkStore, retryActiveForkStore } from '../../fork-store/fork-store'
import { notifyForkBotsChanged } from '../../fork-bots/fork-bots-changed'

const SaveSoul = lazyZodSchema(() =>
  z.strictObject({
    botId: z.string().min(1),
    content: z.string().max(1_000_000),
    revision: z.string().nullable(),
    diskSignature: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .nullable()
  })
)

export function registerBotSoulEditor(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService | undefined
): void {
  ipc.handle(
    'forkBots:readSoul',
    async (event: IpcMainInvokeEvent, botId: unknown, retry: unknown) => {
      if (
        !runtime ||
        event.senderFrame !== event.sender.mainFrame ||
        !isTrustedUIRenderer(event.sender)
      ) {
        throw new Error('Open Soul settings in the main Orca window.')
      }
      const bot = runtime.bots.list().find(({ id }) => id === botId)
      if (!bot) {
        throw new Error('This bot is no longer registered on this computer.')
      }
      if (retry === true) {
        await retryActiveForkStore()
        const store = loadedForkStore()
        if (store) {
          await establishApprovedBotSouls(runtime.bots.list(), store, false).catch(() => {
            console.warn('[bots] Could not retry SOUL initialization.')
          })
        }
      }
      return readBotSoulView(bot)
    }
  )
  ipc.handle(
    'forkBots:saveSoul',
    async (event: IpcMainInvokeEvent, raw: unknown): Promise<FileWriteResult> => {
      if (
        !runtime ||
        event.senderFrame !== event.sender.mainFrame ||
        !isTrustedUIRenderer(event.sender)
      ) {
        throw new Error('Save the final SOUL in the main Orca window.')
      }
      const { botId, content, revision, diskSignature } = SaveSoul.parse(raw)
      const bot = runtime.bots.list().find(({ id }) => id === botId)
      if (!bot) {
        throw new Error('This bot is no longer registered on this computer.')
      }
      const saved = await saveApprovedBotSoul({
        bot,
        home: await canonicalBotHome(bot),
        text: content,
        expectedRevision: revision,
        matchesDisk: (bytes) => diskSignature === (bytes === null ? null : soulRequestHash(bytes)),
        assertStillRegistered: () => {
          if (
            !runtime.bots.list().some(({ id, folder }) => id === botId && folder === bot.folder)
          ) {
            throw new Error('This bot moved while saving its SOUL.')
          }
        }
      })
      if (saved) {
        notifyForkBotsChanged()
      }
      return saved ? { ok: true } : { ok: false, diskConflict: 'changed' }
    }
  )
}
