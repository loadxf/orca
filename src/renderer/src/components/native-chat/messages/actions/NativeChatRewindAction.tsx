import { useNativeChatRewindConfirm } from '../../slack-mirror/native-chat-slack-mirror'
import { Pencil } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { NativeChatRewindSurface } from './use-native-chat-rewind-host'

export function NativeChatRewindAction({
  itemId,
  rewind
}: {
  itemId: string
  rewind: NativeChatRewindSurface
}) {
  const t = useTranslate()
  const confirm = useNativeChatRewindConfirm()
  // Fork: the owner's Edit; it goes back to just before the message and returns it to the composer.
  const label = t('fork.messageActions.edit', 'Edit message')
  // Not offered while the agent works or the chat goes back.
  if (rewind.disabledReason) {
    return null
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={label}
          onClick={() => void rewind.request(itemId, confirm)}
        >
          <Pencil className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
