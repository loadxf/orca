// "Move to project" and "Remove from project" on a bot chat's menu (fork-owned).
import type React from 'react'
import { FolderInput, FolderMinus } from 'lucide-react'
import {
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'
import { isLocalExecutionHost } from '../../../../shared/execution-host/execution-host'
import {
  setBotChatProject,
  useBotChatProjectFilings,
  useLocalProjects
} from './use-bot-chat-projects'

const CONTEXT = {
  Item: ContextMenuItem,
  Sub: ContextMenuSub,
  SubTrigger: ContextMenuSubTrigger,
  SubContent: ContextMenuSubContent,
  RadioGroup: ContextMenuRadioGroup,
  RadioItem: ContextMenuRadioItem
}

const DROPDOWN = {
  Item: DropdownMenuItem,
  Sub: DropdownMenuSub,
  SubTrigger: DropdownMenuSubTrigger,
  SubContent: DropdownMenuSubContent,
  RadioGroup: DropdownMenuRadioGroup,
  RadioItem: DropdownMenuRadioItem
}

/** The Home chat is never filed; bots on other computers are not covered yet. */
export function botChatCanBeFiled(
  bot: { hostId: string },
  chat: Pick<BotChatTreeChat, 'origin'>
): boolean {
  return isLocalExecutionHost(bot.hostId) && chat.origin !== 'home'
}

export function BotChatProjectMenuItems({
  bot,
  chat,
  kind
}: {
  bot: { id: string; hostId: string }
  chat: BotChatTreeChat
  kind: 'dropdown' | 'context'
}): React.JSX.Element | null {
  const t = useTranslate()
  const projects = useLocalProjects()
  const filed = useBotChatProjectFilings().get(chat.chatId)
  if (!botChatCanBeFiled(bot, chat) || projects.length === 0) {
    return null
  }
  const M = kind === 'context' ? CONTEXT : DROPDOWN
  return (
    <>
      <M.Sub>
        <M.SubTrigger>
          <FolderInput className="size-3.5" />
          {t('fork.bots.chats.moveToProject', 'Move to project')}
        </M.SubTrigger>
        <M.SubContent className="scrollbar-sleek max-h-80 w-56 overflow-y-auto">
          <M.RadioGroup
            value={filed?.projectId ?? ''}
            onValueChange={(projectId) => setBotChatProject(chat.chatId, bot.id, projectId)}
          >
            {projects.map((project) => (
              <M.RadioItem key={project.id} value={project.id}>
                <span className="truncate">{project.displayName}</span>
              </M.RadioItem>
            ))}
          </M.RadioGroup>
        </M.SubContent>
      </M.Sub>
      {filed ? (
        <M.Item onSelect={() => setBotChatProject(chat.chatId, bot.id, null)}>
          <FolderMinus className="size-3.5" />
          {t('fork.bots.chats.removeFromProject', 'Remove from project')}
        </M.Item>
      ) : null}
    </>
  )
}
