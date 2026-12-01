import { useTranslate } from '@/i18n/use-translate'

/** Steps 3 and 4 are not built: nothing yet keeps other people's messages from the assistant's tools. */
export function AssistantReachNote(): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="text-muted-foreground px-1 text-xs">
      {t(
        'fork.assistant.reachNote',
        'This is your assistant. It has tools. If you connect Slack, Google or other apps to it, messages from other people can reach it while it has them: Orca doesn’t keep them apart yet.'
      )}
    </p>
  )
}
