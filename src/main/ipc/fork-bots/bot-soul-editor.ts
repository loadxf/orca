import { z } from 'zod'
import type { IpcMainInvokeEvent } from 'electron'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import {
  compareDiskWritePrecondition,
  type FileWriteResult
} from '../../../shared/file-write/file-write-disk-precondition'
import {
  approvedSoulRevision,
  canonicalBotHome,
  saveApprovedBotSoul
} from '../../bots/bot-approved-soul'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import { isTrustedUIRenderer } from '../ui'

const SaveSoul = lazyZodSchema(() =>
  z.strictObject({
    botId: z.string().min(1),
    content: z.string().max(1_000_000),
    diskPrecondition: z.strictObject({
      expectedSignature: z.string(),
      allowMissing: z.boolean().optional(),
      requireLosslessUtf8: z.boolean().optional()
    })
  })
)

export function registerBotSoulEditor(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService | undefined
): void {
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
      const { botId, content, diskPrecondition } = SaveSoul.parse(raw)
      const bot = runtime.bots.list().find(({ id }) => id === botId)
      if (!bot) {
        throw new Error('This bot is no longer registered on this computer.')
      }
      const revision = approvedSoulRevision(botId)
      let conflict: 'changed' | 'missing' | 'not-utf8' = 'changed'
      const saved = await saveApprovedBotSoul({
        bot,
        home: await canonicalBotHome(bot),
        text: content,
        expectedRevision: revision,
        matchesDisk: (bytes) => {
          const decoded = bytes?.toString('utf8') ?? null
          const result = compareDiskWritePrecondition(diskPrecondition, decoded, content)
          if (result === null || result === 'identical') {
            return true
          }
          conflict = result
          return false
        },
        assertStillRegistered: () => {
          if (
            !runtime.bots.list().some(({ id, folder }) => id === botId && folder === bot.folder)
          ) {
            throw new Error('This bot moved while saving its SOUL.')
          }
        }
      })
      return saved ? { ok: true } : { ok: false, diskConflict: conflict }
    }
  )
}
