import type React from 'react'
import { Check } from 'lucide-react'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useFinishChatAction } from './use-finish-chat-action'

/** Finalize Chat at the head of a menu opened from a finished chat's row, ruled off from the rest. */
export function FinalizeChatMenuItem({
  target,
  sessionId
}: {
  target: RuntimeClientTarget
  sessionId: string
}): React.JSX.Element {
  const t = useTranslate()
  const { runFinish } = useFinishChatAction({ target, sessionId })
  return (
    <>
      <DropdownMenuItem onSelect={() => void runFinish()}>
        <Check className="size-3.5 text-chat-condition-done" />
        {t('fork.finishChat.action', 'Finalize Chat')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  )
}
