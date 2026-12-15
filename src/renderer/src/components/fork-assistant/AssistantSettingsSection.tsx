// The top of the assistant's settings: what sets it apart from other bots, then all of its own settings.
import { useId } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { AssistantReachNote } from './AssistantReachNote'
import { AssistantAlwaysAllow } from './AssistantAlwaysAllow'
import { AssistantProviderCheck } from './AssistantProviderCheck'
import { AssistantLimits } from './AssistantLimits'
import { AssistantRoutines } from './AssistantRoutines'
import { AssistantDelegation } from './AssistantDelegation'

export function AssistantSettingsSection(): React.JSX.Element {
  const t = useTranslate()
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      data-assistant-settings=""
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex flex-col gap-1.5 rounded-[10px] border border-border px-2 py-3">
        <h2 id={titleId} className="px-1 text-sm leading-5 font-semibold text-foreground">
          {t('fork.assistant.settings.title', 'Personal assistant')}
        </h2>
        <p className="px-1 text-xs leading-[17px] text-foreground">
          {t(
            'fork.assistant.settings.about',
            'Your permanent personal assistant, set apart from your other bots: it can’t be deleted, it reads every bot’s chats and memory, and it reviews your chats each night to learn.'
          )}
        </p>
        <AssistantReachNote />
      </div>
      <div className="flex flex-col gap-3 rounded-[10px] bg-foreground/[0.035] px-2 py-3 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-3">
        <AssistantAlwaysAllow />
        <AssistantDelegation />
        <AssistantProviderCheck />
        <AssistantLimits />
        <AssistantRoutines />
      </div>
    </section>
  )
}
