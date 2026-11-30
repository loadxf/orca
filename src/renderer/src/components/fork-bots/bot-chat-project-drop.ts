import { useEffect } from 'react'
import type React from 'react'
import { useAppStore } from '@/store'
import { getProjectHostSetupForRepo } from '../../../../shared/project/host-setup/project-host-setup-lookup'
import { isLocalExecutionHost } from '../../../../shared/execution-host/execution-host'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'
import { setBotChatProject } from './use-bot-chat-projects'

const BOT_CHAT_DRAG_TYPE = 'application/x-orca-fork-bot-chat'
// Project headers already mark themselves with their repo id for header drags.
const PROJECT_HEADER_SELECTOR = '[data-repo-header-id]'
const DROP_HIGHLIGHT = 'bg-sidebar-accent'

type DraggedChat = { chatId: string; botId: string }

function readDraggedChat(event: DragEvent): DraggedChat | null {
  try {
    const parsed: unknown = JSON.parse(event.dataTransfer?.getData(BOT_CHAT_DRAG_TYPE) ?? '')
    return typeof parsed === 'object' &&
      parsed !== null &&
      'chatId' in parsed &&
      typeof parsed.chatId === 'string' &&
      'botId' in parsed &&
      typeof parsed.botId === 'string'
      ? { chatId: parsed.chatId, botId: parsed.botId }
      : null
  } catch {
    // A drag from elsewhere carrying our type with other data is not a chat.
    return null
  }
}

/** The local project a project header stands for, or null for headers that cannot take a chat. */
function headerProjectId(header: Element): string | null {
  const repoId = header.getAttribute('data-repo-header-id')
  const { repos, projectHostSetups } = useAppStore.getState()
  const repo = repos.find((entry) => entry.id === repoId)
  if (!repo) {
    return null
  }
  const setup = getProjectHostSetupForRepo(projectHostSetups, repo)
  return isLocalExecutionHost(setup.hostId) ? setup.projectId : null
}

function dropHeader(event: DragEvent): Element | null {
  if (
    !event.dataTransfer?.types.includes(BOT_CHAT_DRAG_TYPE) ||
    !(event.target instanceof Element)
  ) {
    return null
  }
  const header = event.target.closest(PROJECT_HEADER_SELECTOR)
  return header && headerProjectId(header) ? header : null
}

/** Drag props for a chat row: only chats that can be filed carry them. */
export function botChatDragProps(
  bot: { id: string },
  chat: Pick<BotChatTreeChat, 'chatId'>,
  canBeFiled: boolean
): Pick<React.HTMLAttributes<HTMLElement>, 'draggable' | 'onDragStart'> {
  if (!canBeFiled) {
    return {}
  }
  return {
    draggable: true,
    onDragStart: (event) => {
      event.dataTransfer.setData(
        BOT_CHAT_DRAG_TYPE,
        JSON.stringify({ chatId: chat.chatId, botId: bot.id })
      )
      event.dataTransfer.effectAllowed = 'move'
    }
  }
}

/** While mounted, dropping a dragged bot chat on a local project header files it there. */
export function useBotChatProjectDrop(): void {
  useEffect(() => {
    let highlighted: Element | null = null
    const highlight = (header: Element | null): void => {
      if (highlighted !== header) {
        highlighted?.classList.remove(DROP_HIGHLIGHT)
        header?.classList.add(DROP_HIGHLIGHT)
        highlighted = header
      }
    }
    const onDragOver = (event: DragEvent): void => {
      const header = dropHeader(event)
      highlight(header)
      if (header && event.dataTransfer) {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
      }
    }
    const onDrop = (event: DragEvent): void => {
      const header = dropHeader(event)
      highlight(null)
      const chat = header ? readDraggedChat(event) : null
      const projectId = header ? headerProjectId(header) : null
      if (chat && projectId) {
        event.preventDefault()
        setBotChatProject(chat.chatId, chat.botId, projectId)
      }
    }
    const clear = (): void => highlight(null)
    document.addEventListener('dragover', onDragOver)
    document.addEventListener('drop', onDrop)
    document.addEventListener('dragend', clear)
    return () => {
      clear()
      document.removeEventListener('dragover', onDragOver)
      document.removeEventListener('drop', onDrop)
      document.removeEventListener('dragend', clear)
    }
  }, [])
}
