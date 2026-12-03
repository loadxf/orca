// The assistant's per-chat and per-day records would grow without end. Once a night, those that can
// no longer matter go: done-today marks past a week, prep marks for meetings long over, the review's
// own runs past a month, read markers of chats long quiet and no longer queued, approved tool calls
// never made again, and the kind and "need answered" marks of outside chats that no longer exist.
import { botMemoryDate } from '../../shared/bot-memory-lines'
import { forkBotOfSession, forkSessionBotsInstalled } from '../fork-bots/fork-session-bot'
import type { ForkStore } from '../fork-store/fork-store'
import { CHAT_KIND } from './assistant-chat-kind'
import { NEED_ANSWERED } from './assistant-outside-turns'
import { isQueuedForReview, REVIEW_MARKER, REVIEW_RUNS } from './assistant-review-queue'
import { ROUTINES_KNOWN } from './assistant-routine-notice'
import { ROUTINES_DONE } from './assistant-routines'
import { TOOL_PASS, TOOL_PASS_MS } from './assistant-tool-hold'

const DAY_MS = 24 * 60 * 60_000

export function pruneAssistantRecords(
  store: ForkStore,
  automationIds: readonly string[],
  now = Date.now(),
  chatExists: (sessionId: string) => boolean = (id) => forkBotOfSession(id) !== null
): void {
  const weekAgo = botMemoryDate(new Date(now - 7 * DAY_MS))
  // `<routine>:<day>`, or `prep:<start>:<title>` whose start begins with its day.
  store.prune(ROUTINES_DONE, ({ key }) => {
    const day = key.startsWith('prep:') ? key.slice(5, 15) : key.slice(key.indexOf(':') + 1)
    return day >= weekAgo
  })
  store.prune(TOOL_PASS, ({ value }) => typeof value === 'number' && now - value < TOOL_PASS_MS)
  store.prune(REVIEW_RUNS, ({ value }) => typeof value === 'number' && now - value < 30 * DAY_MS)
  store.prune(
    REVIEW_MARKER,
    ({ key, value }) =>
      isQueuedForReview(key, store) || (typeof value === 'number' && now - value < 90 * DAY_MS)
  )
  // Only once the list is known: an empty read would make every routine look new again.
  if (automationIds.length > 0) {
    const live = new Set(automationIds)
    store.prune(ROUTINES_KNOWN, ({ key }) => key === '_started' || live.has(key))
  }
  // A chat with no record of its kind counts as outside already, so dropping an outside one of a chat
  // that is gone changes nothing; a "yours" kind is kept.
  if (forkSessionBotsInstalled()) {
    store.prune(CHAT_KIND, ({ key, value }) => value !== 'outside' || chatExists(key))
    store.prune(NEED_ANSWERED, ({ key }) => chatExists(key))
  }
}
