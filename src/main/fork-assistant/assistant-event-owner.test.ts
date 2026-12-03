// Plan 13: an event that is not the owner's runs the assistant in an outside chat.
import { describe, expect, it, vi } from 'vitest'
import type { AutomationRunEvent } from '../../shared/automation-event-triggers'
import type { NewMail } from '../google/google-gmail-changes'
import { eventIsOwners, mailIsOwnersOwn, runsAsOutsideChat } from './assistant-event-owner'
import { sentMailReaches } from '../google/google-trigger-match'

vi.mock('./assistant-mark', () => ({ assistantBotId: () => 'assistant' }))

const ME = 'me@example.com'
const mail = (over: Partial<NewMail>): NewMail => ({
  id: 'm',
  threadId: 't',
  labelIds: ['SENT', 'INBOX'],
  from: `Me <${ME}>`,
  to: ME,
  cc: '',
  subject: 's',
  snippet: '',
  at: 0,
  senderVerified: true,
  ...over
})
const event = (over: Partial<AutomationRunEvent>): AutomationRunEvent => ({
  triggerId: 'r',
  source: 'gmail',
  event: 'new_email',
  key: 'k',
  occurredAt: 0,
  google: { account: ME, ref: 'x' },
  ...over
})

describe('whose an event is', () => {
  it('is the owner’s only for mail they sent to themselves that Gmail verified', () => {
    expect(mailIsOwnersOwn(ME, mail({}))).toBe(true)
    expect(mailIsOwnersOwn(ME, mail({ senderVerified: false }))).toBe(false)
    expect(mailIsOwnersOwn(ME, mail({ cc: 'dana@example.com' }))).toBe(false)
    expect(mailIsOwnersOwn(ME, mail({ from: 'Dana <dana@example.com>' }))).toBe(false)
    expect(mailIsOwnersOwn(ME, mail({ labelIds: ['INBOX'] }))).toBe(false)
  })

  it('lets sent mail start only the assistant’s rules, and only mail to the owner alone', () => {
    const assistant = { botId: 'assistant', account: ME }
    const builder = { botId: 'builder', account: ME }
    expect(sentMailReaches(assistant, mail({}))).toBe(true)
    expect(sentMailReaches(builder, mail({}))).toBe(false)
    expect(sentMailReaches(assistant, mail({ cc: 'list@example.com' }))).toBe(false)
    expect(sentMailReaches(builder, mail({ labelIds: ['INBOX'], from: 'dana@example.com' }))).toBe(
      true
    )
  })

  it('is never the owner’s from Slack, GitHub, Linear or a webhook, whatever the cloud says', () => {
    expect(eventIsOwners(event({ source: 'slack', fromOwner: true, google: undefined }))).toBe(
      false
    )
    expect(eventIsOwners(event({ source: 'github', fromOwner: true, google: undefined }))).toBe(
      false
    )
    expect(eventIsOwners(event({ source: 'calendar', actor: 'Me', actorId: ME }))).toBe(true)
    expect(
      eventIsOwners(event({ source: 'calendar', actor: ME, actorId: 'dana@example.com' }))
    ).toBe(false)
  })

  it('sends the assistant’s run of a stranger’s event, replayed or not, to an outside chat', () => {
    const stranger = { event: event({ fromOwner: undefined }) }
    expect(runsAsOutsideChat('assistant', stranger, 'assistant')).toBe(true)
    expect(runsAsOutsideChat('assistant', { event: event({ fromOwner: true }) }, 'assistant')).toBe(
      false
    )
    expect(runsAsOutsideChat('assistant', {}, 'assistant')).toBe(false)
    expect(runsAsOutsideChat('builder', stranger, 'assistant')).toBe(false)
  })
})
