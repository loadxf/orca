// The project's room, first under its header in the sidebar (plan 4, 7). Fork-owned.
import React from 'react'
import { Hash } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import { openBotGroup, selectActiveBotGroupRoomId } from '@/lib/bot-group-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import type { BotGroup } from '../../../../shared/bots/bot-group'

function RoomLine({ group }: { group: BotGroup }): React.JSX.Element {
  const t = useTranslate()
  // The room reads unread as its row in the Bots section does: from its home.
  const unread = useAppStore(
    (s) =>
      selectFolderWorkspaces(s)?.find((folder) => folder.id === group.folderWorkspaceId)
        ?.isUnread === true
  )
  const active = useAppStore((s) => {
    const roomId = selectActiveBotGroupRoomId(s)
    return roomId === group.id || (group.threads ?? []).some((thread) => thread.id === roomId)
  })
  const open = (): void => {
    void openBotGroup(group).catch((error: unknown) => toast.error(String(error)))
  }
  return (
    <div
      role="button"
      tabIndex={0}
      data-fork-project-room={group.id}
      aria-current={active ? 'page' : undefined}
      aria-label={t('fork.bots.projectRoom.rowLabel', '{{name}}, the project room', {
        name: group.name
      })}
      className={cn(
        'flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-md pr-2 pl-1 text-xs text-muted-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50',
        active && 'bg-sidebar-accent'
      )}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open()
        }
      }}
    >
      <Hash className="size-3.5 shrink-0" aria-hidden />
      <span className={cn('min-w-0 flex-1 truncate text-foreground', unread && 'font-semibold')}>
        {group.name}
      </span>
    </div>
  )
}

export function ForkProjectRoomLine({ groupId }: { groupId: string }): React.JSX.Element | null {
  const group = useBotGroups().find((entry) => entry.id === groupId)
  return group ? <RoomLine group={group} /> : null
}
