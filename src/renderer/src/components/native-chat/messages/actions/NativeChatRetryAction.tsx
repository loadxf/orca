import { useContext } from 'react'
import { RotateCcw } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatMessageRedoContext } from './use-native-chat-message-redo'

/** Retry beside the newest reply's Copy: the person's message before it is answered again. Drawn
 *  only while the chat is idle and a message of the person's comes before the reply. */
export function NativeChatRetryAction({ replyId }: { replyId: string }) {
  const t = useTranslate()
  const redo = useContext(NativeChatMessageRedoContext)
  if (!redo || redo.busy || !redo.retryable) {
    return null
  }
  const label = t('fork.messageActions.retry', 'Retry response')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={label}
          onClick={() => redo.retry(replyId)}
        >
          <RotateCcw className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
