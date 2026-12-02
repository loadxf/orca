// Plan 6.2 and 17 (A14): whose an event is, decided when its run is launched. Only the owner's own
// mail and their own meetings are theirs; Slack, GitHub, Linear and webhooks never are (P5), even
// when the cloud says the owner did it, because Orca on this computer cannot check that.
import type { AutomationRun } from '../../shared/automations/history/automation-run'
import type { AutomationRunEvent } from '../../shared/automation-event-triggers'
import { mailboxAddresses } from '../../shared/google/email-address-list'
import { senderAddress, type NewMail } from '../google/google-gmail-changes'
import { assistantBotId } from './assistant-mark'

const same = (a: string | undefined, b: string) => a?.trim().toLowerCase() === b.toLowerCase()

/** Mail the owner sent only to themselves, with Gmail's own check that the From address is real. */
export function mailIsOwnersOwn(account: string, mail: NewMail): boolean {
  const others = [...mailboxAddresses(mail.to), ...mailboxAddresses(mail.cc)].filter(
    (address) => !same(address, account)
  )
  return mail.senderVerified && same(senderAddress(mail.from), account) && others.length === 0
}

export function eventIsOwners(event: AutomationRunEvent): boolean {
  if (!event.google) {
    return false
  }
  if (event.source === 'gmail') {
    return event.fromOwner === true
  }
  // The organizer is shown by name when Google has one; then it can't be matched, and is a stranger's.
  return event.source === 'calendar' && same(event.actor, event.google.account)
}

/** A run of the assistant that carries someone else's event runs in a new outside chat. A replayed
 *  event ("run now") carries its text too. */
export function runsAsOutsideChat(
  botId: string,
  run: Pick<AutomationRun, 'event'>,
  assistant: string | null = assistantBotId()
): boolean {
  return botId === assistant && run.event !== undefined && !eventIsOwners(run.event)
}
