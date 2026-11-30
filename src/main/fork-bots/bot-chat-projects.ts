import type { Project, ProjectHostSetup } from '../../shared/project/project-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import type { BotChatProjectFiling } from '../../shared/fork-bots/bot-chat-project-types'
import { getActiveForkStoreFor } from '../fork-store/fork-store'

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

const listeners = new Set<() => void>()

export function onBotChatProjectsChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** First version: bots run on this computer, so a chat can be filed only under a project set up here. */
export function isLocalProject(catalog: ProjectCatalog, projectId: string): boolean {
  return catalog
    .getProjectHostSetups()
    .some((setup) => setup.projectId === projectId && setup.hostId === LOCAL_EXECUTION_HOST_ID)
}

export function listBotChatProjects(catalog: ProjectCatalog): BotChatProjectFiling[] {
  const store = getActiveForkStoreFor(catalog.getProjects())
  return store
    .list(KIND)
    .flatMap((record) =>
      record.projectId && isStoredFiling(record.value)
        ? [{ chatId: record.key, projectId: record.projectId, ...record.value }]
        : []
    )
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
  for (const listener of listeners) {
    listener()
  }
}
