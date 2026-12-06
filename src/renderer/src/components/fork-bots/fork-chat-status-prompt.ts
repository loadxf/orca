import type { Translate } from '@/i18n/use-translate'

/** What Get status sends to a chat as the person's own message, naming its goal when it has one. */
export function forkChatStatusPrompt(t: Translate, goal: string | null | undefined): string {
  const ask = t(
    'fork.getStatus.prompt',
    'Status check: what is the current status of this chat and everything it’s running (tasks, workers, subagents)? Summarize progress against the goal, what’s done, what’s in progress, what’s blocked or waiting on me, and the next steps.'
  )
  const objective = goal?.trim()
  return objective
    ? `${ask}\n\n${t('fork.getStatus.goal', 'Goal: {{goal}}', {
        goal: objective,
        interpolation: { escapeValue: false }
      })}`
    : ask
}
