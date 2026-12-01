import { useMemo, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { useShallow } from 'zustand/react/shallow'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { Project } from '../../../../shared/project/project-types'
import type { BotChatProjectFiling } from '../../../../shared/fork-bots/bot-chat-project-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'

type Filings = ReadonlyMap<string, BotChatProjectFiling>

const NO_FILINGS: Filings = new Map()
let filings: Filings = NO_FILINGS
let started = false
const listeners = new Set<() => void>()

async function refresh(): Promise<void> {
  const list = (await window.api.forkBots?.listChatProjects()) ?? []
  filings = new Map(list.map((filing) => [filing.chatId, filing]))
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!started) {
    started = true
    window.api.forkBots?.onChanged(() => void refresh())
    void refresh()
  }
  return () => listeners.delete(listener)
}

const read = (): Filings => filings

/** Every filed bot chat, by chat id, kept current with the host's changes. */
export function useBotChatProjectFilings(): Filings {
  return useSyncExternalStore(subscribe, read, read)
}

export function setBotChatProject(chatId: string, botId: string, projectId: string | null): void {
  void window.api.forkBots?.setChatProject({ chatId, botId, projectId }).catch((error: unknown) => {
    const notHere = String(error).includes('project_not_on_this_computer')
    toast.error(
      notHere
        ? translate(
            'fork.bots.chats.projectNotHere',
            'This project’s bots work on another computer, so its chats can’t be filed here.'
          )
        : translate('fork.bots.chats.moveFailed', 'Couldn’t move the chat.')
    )
  })
}

/** Projects set up on this computer, by name: bots run here, so chats file only under these. */
export function useLocalProjects(): readonly Project[] {
  const [projects, setups] = useAppStore(
    useShallow((state) => [state.projects, state.projectHostSetups] as const)
  )
  return useMemo(() => {
    const local = new Set(
      setups
        .filter((setup) => setup.hostId === LOCAL_EXECUTION_HOST_ID)
        .map((setup) => setup.projectId)
    )
    return projects
      .filter((project) => local.has(project.id))
      .sort((left, right) => left.displayName.localeCompare(right.displayName))
  }, [projects, setups])
}
