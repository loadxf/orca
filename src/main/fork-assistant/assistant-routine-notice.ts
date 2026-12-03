// Plan 7.3 and P12 (A49): a routine that runs the assistant is announced, saying what it may read and
// that it runs with tools. A routine the assistant makes for itself is free; the owner is told, and it
// goes on the activity list. Found on the scheduler's tick by comparing with the routines known.
import { writeInChat } from '../bots/bot-chat-status-line'
import { runtimeBotOwnerNotice } from '../bots/bot-could-not-finish'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { recordActivity } from './assistant-activity'
import { takeMessage } from './assistant-limits'
import { assistantBotId } from './assistant-mark'

export const ROUTINES_KNOWN = 'assistant.routines.known'
const KNOWN = ROUTINES_KNOWN

export function routineCard(name: string, rrule: string, event: boolean): string {
  return event
    ? `A routine now runs the assistant: "${name}", on an event. An event that isn't yours runs it with no tools (plan 6.2).`
    : `A routine now runs the assistant: "${name}" (${rrule}). It runs with tools, under the ask-first list, and can read what its tools reach: your mail, calendar and other bots' chats.`
}

export function noticeNewRoutines(runtime: OrcaRuntimeService): void {
  const assistant = runtime.bots.list().find((bot) => bot.id === assistantBotId())
  const automations = runtime.requireStore().listAutomations?.() ?? []
  if (!assistant) {
    return
  }
  const store = getActiveForkStore()
  const first = store.list(KNOWN).length === 0
  for (const automation of automations) {
    if (automation.bot?.botId !== assistant.id || store.read(KNOWN, automation.id) === true) {
      continue
    }
    store.write(KNOWN, automation.id, true)
    // Those there when this first ran were known before; only new ones are told.
    if (first) {
      continue
    }
    const line = routineCard(automation.name, automation.rrule, Boolean(automation.on?.length))
    writeInChat(
      assistant.chatSessionId ?? undefined,
      { kind: 'status', text: line },
      'assistant-routine'
    )
    recordActivity({ line })
    if (takeMessage()) {
      runtimeBotOwnerNotice(runtime).notify({
        id: `assistant-routine-new:${automation.id}`,
        title: 'A new routine for your assistant',
        body: line
      })
    }
  }
  if (first) {
    store.write(KNOWN, '_started', true)
  }
}
