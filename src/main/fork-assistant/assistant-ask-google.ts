// Plan 5.1 and 5.2 (A23): sending outside as the owner through Google asks first. An email is sent by
// naming a draft, and a draft can change after the owner saw the ask, so the ask keeps the draft's
// message id and recipients and approval refuses a changed draft. A calendar change asks only when
// other people are on the event. The account the assistant would have used is stored with the ask,
// since its token ends at a restart and approval runs as the owner.
import { clipForOwner } from '../../shared/fork-assistant/assistant-asks'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { googleApi, parseGoogleJson } from '../google/google-api-client'
import { GMAIL } from '../google/google-gmail-read'
import { header, MessageSchema } from '../google/google-gmail-message'
import { parseDraftRef } from '../google/google-gmail-write'
import { getCalendarEvent } from '../google/google-calendar-read'
import { googleCallerAccount } from '../runtime/rpc/google-caller-api'
import type { AskFirstRule, HoldContext } from './assistant-ask-hold'

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}
const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : []

/** The params with the account the assistant acts as filled in. */
async function withAccount(params: unknown, context: HoldContext): Promise<unknown> {
  if (!context.runtime || typeof params !== 'object' || params === null) {
    return params
  }
  const account = await googleCallerAccount(
    {
      botToken: text(field(params, 'botToken')) || undefined,
      account: text(field(params, 'account')) || undefined
    },
    { runtime: context.runtime, pairedDeviceId: context.pairedDeviceId }
  )
  return account ? { ...params, account } : params
}

const DraftSchema = lazyZodSchema(() => z.object({ message: MessageSchema }))

type DraftSeen = { messageId: string; to: string; cc: string; bcc: string; subject: string }

async function readDraft(params: unknown): Promise<DraftSeen | null> {
  const api = await googleApi(text(field(params, 'account')) || undefined)
  const id = parseDraftRef(text(field(params, 'ref')))
  const draft = await api.find(
    'gmail',
    `${GMAIL}/drafts/${id}?format=metadata`,
    parseGoogleJson(DraftSchema)
  )
  if (!draft) {
    return null
  }
  const { message } = draft
  return {
    messageId: message.id,
    to: header(message, 'To') ?? '',
    cc: header(message, 'Cc') ?? '',
    bcc: header(message, 'Bcc') ?? '',
    subject: header(message, 'Subject') ?? ''
  }
}

const sendEmail: AskFirstRule = {
  prepare: withAccount,
  snapshot: (params) => readDraft(params),
  recipients: (_params, seen) => ['to', 'cc', 'bcc'].map((key) => text(field(seen, key))),
  summary: (_params, seen) => {
    const subject = text(field(seen, 'subject')) || '(no subject)'
    const to = ['to', 'cc', 'bcc']
      .map((key) => text(field(seen, key)))
      .filter(Boolean)
      .join(', ')
    return `Send the email "${subject}" to ${to || 'unknown'}`
  },
  recheck: async (ask) => {
    const now = await readDraft(ask.params)
    const seenId = field(ask.snapshot, 'messageId')
    return now && now.messageId === seenId ? null : 'the draft changed or is gone since you saw it.'
  }
}

/** The event as the owner saw it, for an update's recheck. */
async function readEvent(params: unknown): Promise<string | null> {
  const api = await googleApi(text(field(params, 'account')) || undefined)
  const view = await getCalendarEvent(api, { ref: text(field(params, 'ref')), now: Date.now() })
  return JSON.stringify(view.event)
}

async function eventHasOthers(params: unknown, context: HoldContext): Promise<boolean> {
  if (list(field(params, 'with')).length > 0 || list(field(params, 'without')).length > 0) {
    return true
  }
  const api = await googleApi(
    text(field(await withAccount(params, context), 'account')) || undefined
  )
  const view = await getCalendarEvent(api, { ref: text(field(params, 'ref')), now: Date.now() })
  return view.event.attendees.some((attendee) => !attendee.self)
}

export const GOOGLE_ASK_RULES: Readonly<Record<string, AskFirstRule>> = {
  'google.gmail.send': sendEmail,
  'google.calendar.create': {
    applies: (params) => list(field(params, 'with')).length > 0,
    prepare: withAccount,
    recipients: (params) => list(field(params, 'with')),
    summary: (params) =>
      `Create the event "${text(field(params, 'title'))}" and invite ${list(field(params, 'with')).join(', ')}`
  },
  'google.calendar.update': {
    applies: eventHasOthers,
    prepare: withAccount,
    snapshot: (params) => readEvent(params),
    summary: (params) =>
      `Change the event ${text(field(params, 'ref'))}, which has other people on it`,
    recheck: async (ask) =>
      (await readEvent(ask.params)) === ask.snapshot ? null : 'the event changed since you saw it.'
  },
  'google.calendar.respond': {
    prepare: withAccount,
    summary: (params) =>
      `Answer the invitation ${text(field(params, 'ref'))}: ${text(field(params, 'answer'))}`
  },
  'google.drive.share': {
    prepare: withAccount,
    recipients: (params) => list(field(params, 'with')),
    summary: (params) =>
      `Share ${text(field(params, 'ref'))} with ${list(field(params, 'with')).join(', ')} as ${text(field(params, 'role'))}`
  },
  'google.docs.comment': {
    prepare: withAccount,
    summary: (params) =>
      `Comment on ${text(field(params, 'ref'))}: "${clipForOwner(text(field(params, 'text')), 200)}"`
  }
}
