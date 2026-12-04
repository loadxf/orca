// The muted "Assistant" label beside the assistant bot's name wherever bots are listed.
import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useIsAssistant } from './use-is-assistant'

export function AssistantNameTag({
  botId,
  className
}: {
  botId: string
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!useIsAssistant(botId)) {
    return null
  }
  return (
    <span
      data-assistant-name-tag=""
      className={cn(
        'shrink-0 text-2xs leading-none font-normal whitespace-nowrap text-muted-foreground',
        className
      )}
    >
      {t('fork.assistant.nameTag', 'Assistant')}
    </span>
  )
}
