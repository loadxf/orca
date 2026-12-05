import type React from 'react'
import { Check } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useFinishChatAction } from './use-finish-chat-action'

/** A chat row's right-click menu where Finalize Chat is its only option, for rows with no other menu. */
export function ChatFinalizeContextMenu({
  target,
  sessionId,
  children
}: {
  target: RuntimeClientTarget
  sessionId: string
  children: React.ReactElement
}): React.JSX.Element {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-44">
        <FinalizeItem target={target} sessionId={sessionId} />
      </ContextMenuContent>
    </ContextMenu>
  )
}

function FinalizeItem({
  target,
  sessionId
}: {
  target: RuntimeClientTarget
  sessionId: string
}): React.JSX.Element {
  const t = useTranslate()
  const { runFinish } = useFinishChatAction({ target, sessionId })
  return (
    <ContextMenuItem onSelect={() => void runFinish()}>
      <Check className="size-3.5 text-chat-condition-done" />
      {t('fork.finishChat.action', 'Finalize Chat')}
    </ContextMenuItem>
  )
}
