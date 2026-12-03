// Plan 9.1 (A50): turn what you just did with the assistant into a skill of its own.
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { useIsAssistant } from './use-is-assistant'

export function AssistantLearnThis({ botId }: { botId: string }): React.JSX.Element | null {
  const t = useTranslate()
  const isAssistant = useIsAssistant(botId)
  const [sending, setSending] = useState(false)
  if (!isAssistant) {
    return null
  }
  return (
    <div className="flex items-center justify-between gap-2 px-1 text-xs">
      <span className="text-muted-foreground">
        {t('fork.assistant.learn.note', 'Make what you just did together a skill of its own.')}
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={sending}
        onClick={() => {
          setSending(true)
          void window.api.forkBots
            .learnThis()
            .then((result) => {
              // The web client's fallback API answers undefined: this works only in the window.
              if (!result?.ok) {
                toast.error(
                  result?.message ??
                    t('fork.assistant.learn.windowOnly', 'Use this in the Orca window.')
                )
              }
            })
            .finally(() => setSending(false))
        }}
      >
        {t('fork.assistant.learn.button', 'Learn this')}
      </Button>
    </div>
  )
}
