import type { AgentPaneThread } from '../threads/activity-thread-types'
import { activityInboxKind } from './activity-inbox'
import type { ActivityInboxEntry } from './activity-inbox-entries'
import type { Bot } from '../../../../../shared/bot-types'

type AgentEntry = Extract<ActivityInboxEntry, { kind: 'agent' }>

/**
 * Opened outcomes stay for this visit; the last opened agent or item stays until another opens. Agent rows
 * follow their pane and bot ownership; missing panes/items are marked gone. Access requests must stay live.
 */
export function withOpenedEntry(
  entries: ActivityInboxEntry[],
  opened: ActivityInboxEntry | null,
  threads: readonly AgentPaneThread[],
  botOfThread?: (thread: AgentPaneThread) => Bot | null
): ActivityInboxEntry[] {
  if (!opened || entries.some((entry) => entry.key === opened.key)) {
    return entries
  }
  if (opened.kind === 'access') {
    return entries
  }
  if (opened.kind !== 'agent') {
    return [...entries, { ...opened, gone: true }]
  }
  const thread = threads.find((candidate) => candidate.paneKey === opened.thread.paneKey)
  if (!thread) {
    return [...entries, { ...opened, gone: true }]
  }
  // Listed again only once it no longer waits on you, so it is no to-do now.
  const { todo: _wasToDo, ...rest } = opened
  return [
    ...entries,
    {
      ...rest,
      thread,
      bot: botOfThread ? botOfThread(thread) : opened.bot,
      at: thread.latestTimestamp,
      ask: activityInboxKind(thread) === 'ask'
    }
  ]
}

export function retainOpenedActivityEntries(
  entries: ActivityInboxEntry[],
  opened: ActivityInboxEntry | null,
  outcomes: Iterable<AgentEntry>,
  threads: readonly AgentPaneThread[],
  mirrored: ReadonlySet<string>,
  botOfThread: (thread: AgentPaneThread) => Bot | null
): ActivityInboxEntry[] {
  let retained = entries
  for (const outcome of outcomes) {
    if (!mirrored.has(outcome.thread.paneKey)) {
      retained = withOpenedEntry(retained, outcome, threads, botOfThread)
    }
  }
  if (
    opened?.kind === 'item' ||
    (opened?.kind === 'agent' && mirrored.has(opened.thread.paneKey))
  ) {
    return retained
  }
  return withOpenedEntry(retained, opened, threads, botOfThread)
}
