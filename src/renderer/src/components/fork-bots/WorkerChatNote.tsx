import { Workflow } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'

/** Takes the composer's place in a worker's chat, which only its bot or parent agent talks to. */
export function WorkerChatNote(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      data-worker-chat-note=""
      className="mx-3 mb-3 flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground"
    >
      <Workflow className="size-3.5 shrink-0" aria-hidden="true" />
      <span>
        {t(
          'fork.workerChat.note',
          'This is a worker chat. To change its work, message the bot or the agent that started it.'
        )}
      </span>
    </div>
  )
}
