import { useTranslate } from '@/i18n/use-translate'

/** What keeps the assistant's reach in check (plan 5 and 6), said where its connectors are set. */
export function AssistantReachNote(): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="text-muted-foreground px-1 text-xs">
      {t(
        'fork.assistant.reachNote2',
        'This is your assistant. It has tools. Messages from other people go to chats of its own that have none, and it asks you before it sends, shares, deletes, spends or changes another bot, unless you switch on Always allow below.'
      )}
    </p>
  )
}
