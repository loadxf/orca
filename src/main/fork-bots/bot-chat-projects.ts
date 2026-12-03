import type { Project, ProjectHostSetup } from '../../shared/project/project-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import type { BotChatProjectFiling } from '../../shared/fork-bots/bot-chat-project-types'
import { getActiveForkStoreFor } from '../fork-store/fork-store'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { projectBotsRunHere } from './fork-computers'
import { PROJECT_NOT_ON_THIS_COMPUTER } from './fork-project-bots'

const KIND = 'bot-chat-project'

export type ProjectCatalog = {
  getProjects(): Project[]
  getProjectHostSetups(): readonly ProjectHostSetup[]
}

type StoredFiling = { botId: string; filedAt: number }

function isStoredFiling(value: unknown): value is StoredFiling {
  return (
    typeof value === 'object' &&
    value !== null &&
    'botId' in value &&
    typeof value.botId === 'string' &&
    'filedAt' in value &&
    typeof value.filedAt === 'number'
  )
}

/** First version: bots run on this computer, so a chat can be filed only under a project set up here. */
export function isLocalProject(catalog: ProjectCatalog, projectId: string): boolean {
  return catalog
    .getProjectHostSetups()
    .some((setup) => setup.projectId === projectId && setup.hostId === LOCAL_EXECUTION_HOST_ID)
}

export function listBotChatProjectsFromStore(
  store: ReturnType<typeof getActiveForkStoreFor>
): BotChatProjectFiling[] {
  return store
    .list(KIND)
    .flatMap((record) =>
      record.projectId && isStoredFiling(record.value)
        ? [{ chatId: record.key, projectId: record.projectId, ...record.value }]
        : []
    )
}

export function listBotChatProjects(catalog: ProjectCatalog): BotChatProjectFiling[] {
  const store = getActiveForkStoreFor(catalog.getProjects())
  return listBotChatProjectsFromStore(store)
}

export function setBotChatProject(
  catalog: ProjectCatalog,
  args: { chatId: string; botId: string; projectId: string | null },
  now = Date.now()
): void {
  const store = getActiveForkStoreFor(catalog.getProjects())
  if (args.projectId === null) {
    store.delete(KIND, args.chatId)
  } else {
    if (!isLocalProject(catalog, args.projectId)) {
      throw new Error('project_not_on_this_computer')
    }
    const filing: StoredFiling = { botId: args.botId, filedAt: now }
    store.write(KIND, args.chatId, filing, args.projectId)
  }
  notifyForkBotsChanged()
}

/** The owner's move from a chat's menu or by dragging: only under a project whose bots run on this
 *  computer, as `orca bot file` allows (fork-filing-project.ts). */
export function fileBotChatByHand(
  catalog: ProjectCatalog,
  args: { chatId: string; botId: string; projectId: string | null }
): void {
  const store = getActiveForkStoreFor(catalog.getProjects())
  if (args.projectId !== null && !projectBotsRunHere(store, catalog, args.projectId)) {
    throw new Error(
      `${PROJECT_NOT_ON_THIS_COMPUTER}: this project's bots do not work on this computer, so its chats are not filed under it.`
    )
  }
  setBotChatProject(catalog, args)
}

/** The project a chat (its /clear root) is filed under, and the bot it was filed for; null if none. */
export function readBotChatProject(
  catalog: ProjectCatalog,
  chatId: string
): { projectId: string; botId: string } | null {
  return listBotChatProjects(catalog).find((filing) => filing.chatId === chatId) ?? null
}
