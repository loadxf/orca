// A project's room has no member controls of its own: its bots and who answers follow the project's
// settings (plan 7), so this stands in for the room's members dialog. Fork-owned.
import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { useForkProjectRooms } from './use-fork-project-rooms'

export function ForkProjectRoomMembersNote({
  group,
  onClose
}: {
  group: BotGroup
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const projectId = useForkProjectRooms().find((room) => room.groupId === group.id)?.projectId
  const projectName = useAppStore(
    (s) => s.projects.find((project) => project.id === projectId)?.displayName ?? ''
  )
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{group.name}</DialogTitle>
          <DialogDescription>
            {t(
              'fork.bots.projectRoom.membersNote',
              "This is {{project}}'s room. Its bots and the bot that answers you follow the project's settings: change them in Project Settings, under Bots.",
              { project: projectName }
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={onClose}>{t('fork.bots.projectRoom.close', 'Close')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
