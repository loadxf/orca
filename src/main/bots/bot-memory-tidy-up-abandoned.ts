// Tidy-up runs recorded without an end that this process never started: a restart cut them off.
import type { Bot } from '../../shared/bot-types'
import { endTidyUp, TIDY_UP_FAILURES, tidyUpState } from './bot-memory-tidy-up'
import type { BotTidyUpRunnerDeps } from './bot-memory-tidy-up-runner-deps'

const checked = new WeakSet<ReadonlySet<string>>()

function abandonedTidyUps(
  bots: readonly Bot[],
  store: BotTidyUpRunnerDeps['store'],
  ownSessions: ReadonlySet<string>
): { botId: string; sessionId: string }[] {
  return bots.flatMap((bot) =>
    tidyUpState(store.get(bot.id))
      .runs.filter((run) => run.endedAt === undefined && !ownSessions.has(run.sessionId))
      .map((run) => ({ botId: bot.id, sessionId: run.sessionId }))
  )
}

export function closeAbandonedTidyUps(
  bots: readonly Bot[],
  store: BotTidyUpRunnerDeps['store'],
  ownSessions: ReadonlySet<string>,
  now: number
): void {
  if (checked.has(ownSessions)) {
    return
  }
  checked.add(ownSessions)
  const cutOff = { error: TIDY_UP_FAILURES.unfinished, alerted: false }
  for (const { botId, sessionId } of abandonedTidyUps(bots, store, ownSessions)) {
    store.update(botId, (state) => ({
      state: { ...state, tidyUp: endTidyUp(tidyUpState(state), sessionId, now, cutOff) },
      result: null
    }))
  }
}
