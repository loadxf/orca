// Plan 7.1 and 7.3 (A48): the follow-up routine. An ordinary time schedule of the assistant, made when
// the owner switches it on: a time run is a chat of the owner's, so it has tools, under the ask-first
// list. It looks for what is stuck and nudges the bot, or tells the owner.
import { getActiveForkStore } from '../fork-store/fork-store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { recordActivity } from './assistant-activity'
import { assistantBotId } from './assistant-mark'

const FOLLOW_UPS = 'assistant.followUps'
export const FOLLOW_UPS_NAME = 'Assistant: follow-ups'
export const FOLLOW_UPS_RRULE = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=10;BYMINUTE=0'

export const FOLLOW_UPS_PROMPT = [
  'Follow-ups. Using the orca command, look for what is stuck and move it on:',
  '- chats of your owner’s bots that wait on your owner (`orca bot chats` for each bot), and requests between bots left unanswered (`orca orchestration inbox`);',
  '- agents that stopped (`orca worktree ps`) and schedules whose last run failed (`orca automations list`).',
  'Nudge a bot with `orca orchestration send --to bot:<name> --type question` when it can move the thing on itself. Tell your owner, in a few lines, only what needs them. Say nothing when nothing is stuck.'
].join('\n')

export function followUpsOn(): boolean {
  return typeof getActiveForkStore().read(FOLLOW_UPS, 'automationId') === 'string'
}

/** Makes or removes the schedule; the owner's switch, from the window only. */
export async function setFollowUps(runtime: OrcaRuntimeService, on: boolean): Promise<void> {
  const store = getActiveForkStore()
  const existing = store.read(FOLLOW_UPS, 'automationId')
  if (!on) {
    if (typeof existing === 'string') {
      await runtime.deleteAutomation(existing).catch(() => undefined)
      store.delete(FOLLOW_UPS, 'automationId')
      recordActivity({ line: 'The follow-up routine was switched off' })
    }
    return
  }
  const bot = runtime.bots.list().find((entry) => entry.id === assistantBotId())
  if (!bot || typeof existing === 'string') {
    return
  }
  const automation = await runtime.createAutomation({
    name: FOLLOW_UPS_NAME,
    prompt: FOLLOW_UPS_PROMPT,
    agentId: bot.agent,
    bot: { botId: bot.id, runsIn: 'new', resultsTo: 'chat' },
    rrule: FOLLOW_UPS_RRULE,
    dtstart: Date.now(),
    enabled: true
  })
  store.write(FOLLOW_UPS, 'automationId', automation.id)
  recordActivity({
    line: 'The follow-up routine was switched on: weekdays at 10:00, with tools'
  })
}
