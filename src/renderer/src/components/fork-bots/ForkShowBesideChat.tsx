// "Show beside chat" on the agent rows under a bot chat (plan 11): a right-click item in the Chats
// panel, and an item in the menu of a worker's workspace line under the chat in the sidebar.
import { createContext, useContext } from 'react'
import { PanelRight } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { revealWorkerPane } from '@/lib/open-orchestration-worker'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTreeChat, BotChatTreeWorker } from '../../../../shared/bots/bot-chat-tree'
import { parseExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Worktree } from '../../../../shared/worktree/types'
import { botChatTakesBesidePanel, showAgentBesideChat } from './show-agent-beside-chat'

export type BesideChatParent = {
  bot: Bot
  chat: BotChatTreeChat
  /** The chat row's own open. */
  openChat: () => void
}

/** A worker that ran an agent: an automation's terminal run or a start that never ran has none. */
function workerHasAgent(worker: BotChatTreeWorker): boolean {
  return !worker.run && !worker.neverStarted && Boolean(worker.dispatchId ?? worker.worktreeId)
}

function useShowBesideLabel(): string {
  return useTranslate()('fork.bots.beside.show', 'Show beside chat')
}

/** A worker row in the Chats panel, with a right-click menu: Show beside chat. */
export function ForkWorkerBesideMenu({
  parent,
  worker,
  onOpen,
  children
}: {
  parent: BesideChatParent | undefined
  worker: BotChatTreeWorker
  /** The row's click, kept as it is. */
  onOpen: (() => void) | undefined
  children: React.ReactNode
}): React.JSX.Element {
  const label = useShowBesideLabel()
  if (!parent || !botChatTakesBesidePanel(parent.chat) || !workerHasAgent(worker)) {
    return <>{children}</>
  }
  const { bot, chat, openChat } = parent
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem
          onSelect={() =>
            void showAgentBesideChat(bot, chat, openChat, {
              title: worker.title,
              dispatchId: worker.dispatchId,
              worktreeId: worker.worktreeId,
              paneKey: worker.paneKey,
              agent: worker.agent,
              openInWorkspace: onOpen
            })
          }
        >
          <PanelRight className="size-3.5" />
          {label}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

const BesideChatScope = createContext<BesideChatParent | null>(null)

/** Marks the workspace lines under a bot chat in the sidebar, so their menu offers Show beside chat. */
export function ForkBesideChatScope({
  parent,
  children
}: {
  parent: BesideChatParent
  children: React.ReactNode
}): React.JSX.Element {
  return <BesideChatScope value={parent}>{children}</BesideChatScope>
}

/** The workspace menu's item for a worker's line under a bot chat; nothing for any other workspace. */
export function ForkShowBesideChatMenuItem({
  worktree
}: {
  worktree: Pick<Worktree, 'id' | 'displayName'>
}): React.JSX.Element | null {
  const parent = useContext(BesideChatScope)
  const label = useShowBesideLabel()
  if (!parent || !botChatTakesBesidePanel(parent.chat)) {
    return null
  }
  const { bot, chat, openChat } = parent
  // The chat's own record of the worker, when its page of workers lists it.
  const worker = [...chat.running, ...chat.finished].find(
    (entry) => entry.worktreeId === worktree.id
  )
  if (worker && !workerHasAgent(worker)) {
    return null
  }
  const host = worker ? parseExecutionHostId(worker.hostId) : null
  const openInWorkspace = (): void =>
    revealWorkerPane(
      worktree.id,
      worker?.paneKey ?? null,
      host?.kind === 'runtime' ? host.id : undefined
    )
  return (
    <>
      <DropdownMenuItem
        onSelect={() =>
          void showAgentBesideChat(bot, chat, openChat, {
            title: worker?.title || worktree.displayName,
            dispatchId: worker?.dispatchId,
            worktreeId: worktree.id,
            paneKey: worker?.paneKey,
            agent: worker?.agent,
            openInWorkspace
          })
        }
      >
        <PanelRight className="size-3.5" />
        {label}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  )
}
