// The Google account a google.* call acts as, once the calling run may use Google at all, and who a
// bot's write is for when someone other than its owner asked.
import { askedByLine, withAskedBy, type BotWriteTurn } from '../../bots/bot-owner-writes'
import { GOOGLE_OWNER_ONLY, readGoogleRefusal } from '../../bots/bot-google-access'
import { botOfToken } from '../../bots/bot-of-caller'
import { botOfSession } from '../../bots/bot-session-tabs'
import { googleApi, type GoogleApi, type GoogleWrite } from '../../google/google-api-client'
import { listGoogleAccounts, readGoogleDefaultAccount } from '../../google/google-credential-store'
import { gmailLinksAccount } from '../../google/google-gmail-ref'
import {
  botGoogleAccess,
  botGoogleAccountFilter,
  botGoogleDefault,
  botMayUseGoogleAccount,
  googleAccountNotAllowed
} from '../../../shared/google/google-bot-accounts'
import { InvalidArgumentError, type RpcContext } from './core'
import { readBotWriteTurn } from './methods/bot-write-turn'
import { forkCallerOf } from '../../fork-bots/fork-caller'
import {
  assertWillyAuthorityCurrent,
  claimWillyExternalEffect,
  willyAuthority
} from '../../fork-assistant/willy-owner-authority'
import {
  willyGoogleActionArgs,
  type willyGoogleActions
} from '../../../shared/fork-assistant/willy-google-actions'
import { isDeepStrictEqual } from 'node:util'

import { resolveGoogleConnect } from '../../google/google-connect-slot'

export const GOOGLE_UNAVAILABLE = 'Google is not available on this computer. Update Orca on it.'

export async function requireGoogleConnect() {
  const installed = await resolveGoogleConnect()
  if (!installed) {
    throw new Error(GOOGLE_UNAVAILABLE)
  }
  return installed
}

/** A bot's token, even an ended one, is refused; no token is the owner's terminal, Settings or phone. */
export function refuseGoogleSettingsFromBot(
  botToken: string | undefined,
  context: RpcContext
): void {
  if (botOfToken(context.runtime, botToken, context.pairedDeviceId).kind !== 'owner') {
    throw new InvalidArgumentError(GOOGLE_OWNER_ONLY)
  }
}

type GoogleCaller = { botToken?: string; callerSessionId?: string }

type GoogleAction = keyof typeof willyGoogleActions

export function assertGoogleBotAccount(
  params: GoogleCaller,
  context: RpcContext,
  account: string
): void {
  const actor = forkCallerOf(context)
  const googleActor = botOfToken(context.runtime, params.botToken, context.pairedDeviceId)
  if (
    actor.kind !== 'bot' ||
    googleActor.kind !== 'bot' ||
    googleActor.bot.id !== actor.botId ||
    (params.callerSessionId !== undefined && params.callerSessionId !== actor.sessionId) ||
    !botMayUseGoogleAccount(botGoogleAccess(googleActor.bot), account)
  ) {
    throw new InvalidArgumentError('Google requires the calling bot’s access to the named account.')
  }
}

function assertGoogleTarget(
  method: GoogleAction,
  args: NonNullable<ReturnType<typeof willyGoogleActionArgs>>,
  write: GoogleWrite
): void {
  const url = new URL(write.url)
  let matches = false
  if (method === 'google.calendar.create' && 'calendar' in args) {
    matches =
      write.method === 'POST' &&
      url.pathname === `/calendar/v3/calendars/${encodeURIComponent(args.calendar)}/events`
  } else if (method === 'google.calendar.delete' && 'calendar' in args && 'ref' in args) {
    matches =
      write.method === 'DELETE' &&
      url.pathname ===
        `/calendar/v3/calendars/${encodeURIComponent(args.calendar)}/events/${args.ref}` &&
      url.searchParams.get('sendUpdates') === 'none'
  } else if (method === 'google.docs.comment' && 'ref' in args && 'text' in args) {
    matches = write.method === 'POST' && url.pathname === `/drive/v3/files/${args.ref}/comments`
  } else if (method === 'google.drive.share' && 'role' in args) {
    matches =
      write.method === 'POST' &&
      url.pathname === `/drive/v3/files/${args.ref}/permissions` &&
      isDeepStrictEqual(write.json, { type: 'user', role: args.role, emailAddress: args.with[0] })
  }
  if (!matches || url.origin !== 'https://www.googleapis.com') {
    throw new InvalidArgumentError(
      'The resolved Google operation differs from the authorized target.'
    )
  }
}

export async function googleMutationApiForCaller(
  method: GoogleAction,
  params: GoogleCaller & { account?: string },
  context: RpcContext
): Promise<GoogleApi> {
  const actor = forkCallerOf(context)
  assertWillyAuthorityCurrent(actor)
  const proof = willyAuthority(actor, method)
  if (!proof || proof.ordinary) {
    return googleApiForCaller(params, context)
  }
  const args = willyGoogleActionArgs(method, params)
  if (!args || actor.kind !== 'bot') {
    throw new InvalidArgumentError('Use exact Google arguments for this verified request.')
  }
  const recheck = () => {
    assertWillyAuthorityCurrent(actor)
    assertGoogleBotAccount(params, context, args.account)
  }
  recheck()
  let claimed = false
  return googleApi(args.account, undefined, (write) => {
    recheck()
    assertGoogleTarget(method, args, write)
    if (!claimed) {
      claimWillyExternalEffect(actor, method, args)
      claimed = true
    }
  })
}

/** `gmailRefs`: the Gmail refs a command names; a web link's account stands in for --account. */
export async function googleApiForCaller(
  params: GoogleCaller & { account?: string },
  context: RpcContext,
  gmailRefs: readonly (string | undefined)[] = []
): Promise<GoogleApi> {
  const refusal = readGoogleRefusal(context.runtime, params.botToken, context.pairedDeviceId)
  if (refusal) {
    throw new InvalidArgumentError(refusal)
  }
  const linked = params.account
    ? undefined
    : await gmailLinksAccount(
        gmailRefs.filter((ref) => ref !== undefined),
        () => callerGoogleAccounts(params, context)
      )
  const actor = forkCallerOf(context)
  const proof = willyAuthority(actor)
  const account = await googleCallerAccount(
    linked ? { ...params, account: linked } : params,
    context
  )
  if (!proof?.ordinary) {
    return googleApi(account)
  }
  const selected = await googleApi(account)
  const beforeWrite = () => {
    assertWillyAuthorityCurrent(actor)
    const refused = readGoogleRefusal(context.runtime, params.botToken, context.pairedDeviceId)
    if (refused) {
      throw new InvalidArgumentError(refused)
    }
    assertGoogleBotAccount(params, context, selected.email)
  }
  beforeWrite()
  return googleApi(selected.email, undefined, beforeWrite)
}

/** The connected accounts this caller may name: a bot limited to some sees only those. */
async function callerGoogleAccounts(params: GoogleCaller, context: RpcContext): Promise<string[]> {
  const caller = botOfToken(context.runtime, params.botToken, context.pairedDeviceId)
  const mayUse =
    caller.kind === 'bot' ? botGoogleAccountFilter(botGoogleAccess(caller.bot)) : undefined
  const emails = (await listGoogleAccounts()).map((entry) => entry.email)
  return mayUse ? emails.filter(mayUse) : emails
}

/**
 * The account a call acts as. A bot limited to some accounts may name only those, and without
 * --account uses its own default; the owner, and a bot with every account, keep the computer's.
 */
export async function googleCallerAccount(
  params: GoogleCaller & { account?: string },
  context: Pick<RpcContext, 'runtime' | 'pairedDeviceId'>
): Promise<string | undefined> {
  const caller = botOfToken(context.runtime, params.botToken, context.pairedDeviceId)
  const access = caller.kind === 'bot' ? botGoogleAccess(caller.bot) : null
  if (caller.kind !== 'bot' || access?.kind !== 'some') {
    return params.account
  }
  if (params.account) {
    if (!botMayUseGoogleAccount(access, params.account)) {
      throw new InvalidArgumentError(
        googleAccountNotAllowed(caller.bot.name, params.account, access)
      )
    }
    return params.account
  }
  const fallback = botGoogleDefault(access, await readGoogleDefaultAccount())
  if ('unreadable' in fallback) {
    throw new InvalidArgumentError(
      `Couldn't read this computer's default Google account. ${fallback.unreadable} Name one with --account: ${access.accounts.join(', ')}.`
    )
  }
  const account = fallback.email
  if (!account) {
    throw new InvalidArgumentError(
      `No Google account is chosen for ${caller.bot.name}. Ask your owner to choose one in Orca.`
    )
  }
  return account
}

/** The calling bot's turn for a write it makes as its owner; null for the owner, when unreadable, or
 *  when the session named is not a chat of the token's bot. */
async function readGoogleWriteTurn(
  caller: GoogleCaller,
  context: RpcContext
): Promise<BotWriteTurn | null> {
  const bot = botOfToken(context.runtime, caller.botToken, context.pairedDeviceId)
  const sessionId = caller.callerSessionId
  if (
    bot.kind !== 'bot' ||
    !sessionId ||
    botOfSession(context.runtime.bots, sessionId)?.id !== bot.bot.id
  ) {
    return null
  }
  return readBotWriteTurn(context.runtime, sessionId, context.pairedDeviceId).catch(
    (error: unknown) => {
      console.warn('[bots] could not read the turn for a Google write', error)
      return null
    }
  )
}

/** "asked by <name> via <bot>" for a bot's write when someone other than its owner asked, else null. */
export async function googleWriteAskedBy(
  caller: GoogleCaller,
  context: RpcContext
): Promise<string | null> {
  return askedByLine(await readGoogleWriteTurn(caller, context))
}

/** The text ending with "asked by <name> via <bot>" when a bot writes it for someone else. */
export async function attributedGoogleText(
  text: string | undefined,
  caller: GoogleCaller,
  context: RpcContext
): Promise<string | undefined> {
  return text === undefined
    ? undefined
    : withAskedBy(text, await readGoogleWriteTurn(caller, context))
}
