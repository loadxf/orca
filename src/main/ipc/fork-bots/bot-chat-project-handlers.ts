import { BrowserWindow, ipcMain } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { BotChatProjectFiling } from '../../../shared/fork-bots/bot-chat-project-types'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  fileBotChatByHand,
  listBotChatProjects,
  type ProjectCatalog
} from '../../fork-bots/bot-chat-projects'
import { onForkBotsChanged } from '../../fork-bots/fork-bots-changed'
import { readProjectRooms } from '../../fork-bots/fork-project-rooms'
import { getActiveForkStoreFor } from '../../fork-store/fork-store'
import type { ForkProjectRoom } from '../../../shared/fork-bots/fork-project-room-types'
import { registerAssistantAskHandlers } from './assistant-ask-handlers'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'

const SetArgs = lazyZodSchema(() =>
  z.object({
    chatId: z.string().min(1).max(256),
    botId: z.string().min(1).max(256),
    projectId: z.string().min(1).max(512).nullable()
  })
)

let stopBroadcast: (() => void) | null = null

export function registerForkBotsHandlers(
  catalog: ProjectCatalog,
  ipc: IpcHandleRegistrar = ipcMain,
  runtime?: OrcaRuntimeService
): void {
  ipc.handle('forkBots:listChatProjects', async (): Promise<BotChatProjectFiling[]> =>
    listBotChatProjects(catalog)
  )
  ipc.handle('forkBots:setChatProject', async (_event, rawArgs: unknown): Promise<void> => {
    fileBotChatByHand(catalog, SetArgs.parse(rawArgs))
  })
  ipc.handle('forkBots:listProjectRooms', async (): Promise<ForkProjectRoom[]> =>
    readProjectRooms(getActiveForkStoreFor(catalog.getProjects()))
  )
  registerAssistantAskHandlers(ipc, runtime)
  stopBroadcast?.()
  stopBroadcast = onForkBotsChanged(() => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send('forkBots:changed')
      }
    }
  })
}
