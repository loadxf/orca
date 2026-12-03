// Plan 7 and 9.3 (A43, A51): the review runs once a night, after Tidy-up's window opens, then the
// assistant's unused skills go to the archive.
import { botMemoryDate } from '../../shared/bot-memory-lines'
import { botHomeFolder } from '../bots/bot-home'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { assistantBotId } from './assistant-mark'
import { reviewNow } from './assistant-review'
import { curateSkills } from './assistant-skill-curator'
import { pruneAssistantRecords } from './assistant-record-pruning'

const NIGHT = { from: 3, until: 8 }
/** The local day the review last ran, kept so a restart inside the window doesn't run it again. */
const LAST_NIGHT = 'assistant.review.lastNight'
let lastNight = ''

function readLastNight(): string {
  try {
    const kept = getActiveForkStore().read(LAST_NIGHT, 'day')
    return typeof kept === 'string' ? kept : lastNight
  } catch {
    return lastNight
  }
}

function writeLastNight(day: string): void {
  lastNight = day
  try {
    getActiveForkStore().write(LAST_NIGHT, 'day', day)
  } catch {
    // No fork store: this run of Orca still remembers it.
  }
}

/** On the scheduler's minute tick: once a night, after Tidy-up's window opens. */
export function assistantReviewTick(runtime: OrcaRuntimeService, now = new Date()): void {
  const day = botMemoryDate(now)
  if (now.getHours() < NIGHT.from || now.getHours() >= NIGHT.until || readLastNight() === day) {
    return
  }
  writeLastNight(day)
  const assistant = runtime.bots.list().find((bot) => bot.id === assistantBotId())
  void reviewNow(runtime)
    // Plan 9.3 (A51): then its unused skills go to the archive.
    .then(() => (assistant ? curateSkills(botHomeFolder(assistant)) : []))
    .catch((error: unknown) => console.warn('[assistant] review failed', error))
    .then(() =>
      pruneAssistantRecords(
        getActiveForkStore(),
        (runtime.requireStore().listAutomations?.() ?? []).map((automation) => automation.id),
        now.getTime()
      )
    )
    .catch((error: unknown) => console.warn('[assistant] could not drop old records', error))
}
