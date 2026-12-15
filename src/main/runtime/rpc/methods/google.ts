// google.*: this host's Google client, the accounts signed in on it, and which bots may use them.
// Tokens stay on this host; clients see emails and per-service states only.
import { GOOGLE_OWNER_ONLY, readGoogleRefusal } from '../../../bots/bot-google-access'
import { botOfToken } from '../../../bots/bot-of-caller'
import type { GoogleConnect } from '../../../google/google-connect'
import { resolveGoogleConnect } from '../../../google/google-connect-slot'
import type { GoogleStatusView } from '../../../../shared/google/google-connect-types'
import {
  botAskerKeys,
  botOtherAskers,
  googleWhoCanAskWarning
} from '../../../../shared/google/google-who-can-ask-warning'
import {
  GoogleBotAccessSetParams,
  GoogleBotConnectedParams,
  GoogleClientExportParams,
  GoogleClientImportParams,
  GoogleDefaultSetParams,
  GoogleDisconnectParams,
  GoogleStatusParams
} from '../../../../shared/rpc-contract/google-params'
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { Bot } from '../../../../shared/bot-types'
import { BotFailureError } from '../../../../shared/bots/bot-failure-copy'
import { defineMethod, InvalidArgumentError } from '../core'
import {
  GOOGLE_UNAVAILABLE,
  googleCallerAccount,
  requireGoogleConnect,
  refuseGoogleSettingsFromBot
} from '../google-caller-api'
import { readGoogleDefaultAccount } from '../../../google/google-credential-store'
import {
  botGoogleAccess,
  botGoogleAccountFilter,
  botGoogleDefault,
  type BotGoogleAccess
} from '../../../../shared/google/google-bot-accounts'
import { tellBotCardAnswer } from './bots-offer-answer'
import { isOwnerRpcCaller } from '../../../fork-pairing/owner-caller'
import { GOOGLE_SIGN_IN_METHODS } from './google-sign-in-methods'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { willyAuthority } from '../../../fork-assistant/willy-owner-authority'
import { assertWillyBusinessEffectCurrent } from '../../../fork-assistant/willy-effect-context'

async function statusView(
  runtime: OrcaRuntimeService,
  connect: GoogleConnect
): Promise<Omit<GoogleStatusView, 'accounts'>> {
  return {
    client: await connect.client(),
    bots: runtime.bots.enabled()
      ? runtime.bots
          .list()
          .filter((bot) => bot.google === true)
          .map((bot) => ({
            id: bot.id,
            name: bot.name,
            ...(bot.googleAccounts ? { accounts: bot.googleAccounts } : {})
          }))
      : []
  }
}

/** The account a bot's calls without --account use, read once from this computer's default. */
async function botDefaultAccount(access: BotGoogleAccess): Promise<string | null> {
  const read = botGoogleDefault(access, await readGoogleDefaultAccount())
  return 'email' in read ? read.email : null
}

async function pickAccount(connect: GoogleConnect, wanted: string | undefined): Promise<string> {
  if (wanted) {
    return wanted
  }
  const accounts = await connect.accounts()
  if (accounts.length === 1 && accounts[0]) {
    return accounts[0].email
  }
  throw new InvalidArgumentError(
    accounts.length === 0
      ? 'No Google account is connected on this computer.'
      : `Name the account with --account: ${accounts.map((account) => account.email).join(', ')}.`
  )
}

/** What the bot reads when its owner's Connect card signs in an account: a fact, not an order. */
export function googleConnectedLine(account: string, defaultAccount: string | null): string {
  if (!defaultAccount) {
    return `Connected Google account ${account}.`
  }
  return account === defaultAccount
    ? `Connected Google account ${account} (now the default).`
    : `Connected Google account ${account} (the default stays ${defaultAccount}).`
}

// `workspace`: anyone who can run commands here could run the sign-in in a terminal anyway.
const GOOGLE_ASKERS_CHANGED =
  'Who can ask changed while you were confirming. Review it and turn Google on again.'

function sameKeys(shown: readonly string[], current: readonly string[]): boolean {
  const a = new Set(shown)
  const b = new Set(current)
  return a.size === b.size && [...a].every((key) => b.has(key))
}

function sameGoogleAccess(
  read: { on: boolean; accounts?: readonly string[] },
  current: Pick<Bot, 'google' | 'googleAccounts'>
): boolean {
  const before = botGoogleAccess({ google: read.on, googleAccounts: read.accounts?.slice() })
  const now = botGoogleAccess(current)
  return before.kind === 'some' && now.kind === 'some'
    ? sameKeys(before.accounts, now.accounts)
    : before.kind === now.kind
}

export const GOOGLE_METHODS = [
  defineMethod({
    name: 'google.status',
    permission: 'workspace',
    params: GoogleStatusParams,
    handler: async (
      { check, botToken },
      { runtime, pairedDeviceId }
    ): Promise<GoogleStatusView> => {
      const connect = await requireGoogleConnect()
      // A bot without every account sees (and a check reads tokens of) only its own accounts, none
      // while Google is off for it, and the default its own calls use; the owner sees them all.
      const caller = botOfToken(runtime, botToken, pairedDeviceId)
      const access = caller.kind === 'bot' ? botGoogleAccess(caller.bot) : null
      const only = access ? botGoogleAccountFilter(access) : undefined
      const [accounts, clientKey] = check
        ? await Promise.all([connect.checkAccounts(only), connect.checkClient()])
        : [await connect.accounts(), await connect.clientCheck()]
      const defaultAccount =
        access && only ? await botDefaultAccount(access) : await connect.defaultAccount()
      return {
        ...(await statusView(runtime, connect)),
        accounts: only ? accounts.filter((account) => only(account.email)) : accounts,
        defaultAccount,
        ...(clientKey ? { clientKey } : {})
      }
    }
  }),
  defineMethod({
    name: 'google.client.import',
    permission: 'workspace',
    params: GoogleClientImportParams,
    handler: async ({ botToken, file }, ctx) => {
      refuseGoogleSettingsFromBot(botToken, ctx)
      return { client: await (await requireGoogleConnect()).importClient(file) }
    }
  }),
  defineMethod({
    name: 'google.client.export',
    permission: 'workspace',
    params: GoogleClientExportParams,
    handler: async ({ botToken }, ctx) => {
      refuseGoogleSettingsFromBot(botToken, ctx)
      return { file: await (await requireGoogleConnect()).exportClient() }
    }
  }),
  ...GOOGLE_SIGN_IN_METHODS,
  defineMethod({
    name: 'google.disconnect',
    permission: 'workspace',
    params: GoogleDisconnectParams,
    handler: async ({ botToken, account, revoke }, ctx) => {
      if (willyAuthority(forkCallerOf(ctx), 'google.disconnect')) {
        await googleCallerAccount({ botToken, account }, ctx)
      } else {
        refuseGoogleSettingsFromBot(botToken, ctx)
      }
      const connect = await requireGoogleConnect()
      const selected = await pickAccount(connect, account)
      assertWillyBusinessEffectCurrent()
      return connect.disconnect(selected, revoke === true)
    }
  }),
  defineMethod({
    name: 'google.default.set',
    permission: 'workspace',
    params: GoogleDefaultSetParams,
    // A bot with Google on may switch the default when its owner asks; it only picks among connected accounts.
    handler: async ({ botToken, account }, ctx) => {
      const refusal = readGoogleRefusal(ctx.runtime, botToken, ctx.pairedDeviceId)
      if (refusal) {
        throw new InvalidArgumentError(refusal)
      }
      // A bot limited to some accounts may only pick among them.
      await googleCallerAccount({ botToken, account }, ctx)
      const connect = await requireGoogleConnect()
      assertWillyBusinessEffectCurrent()
      return { defaultAccount: await connect.setDefaultAccount(account) }
    }
  }),
  defineMethod({
    name: 'google.bot.set',
    permission: 'workspace',
    params: GoogleBotAccessSetParams,
    handler: async (
      { botToken, botId, on, accounts, allAccounts, basedOn, confirmedAskers },
      ctx
    ) => {
      refuseGoogleSettingsFromBot(botToken, ctx)
      ctx.runtime.bots.assertEnabled()
      const bot = await ctx.runtime.bots.update(botId, (current) => {
        if (on && confirmedAskers && !sameKeys(confirmedAskers, botAskerKeys(current))) {
          throw new InvalidArgumentError(GOOGLE_ASKERS_CHANGED)
        }
        if (on && basedOn && !sameGoogleAccess(basedOn, current)) {
          throw new BotFailureError('googleAccountsChanged')
        }
        if (!on) {
          return { google: false, googleAccounts: undefined }
        }
        if (accounts) {
          return { google: true, googleAccounts: [...new Set(accounts)] }
        }
        // A plain on (phone setup, older clients) keeps a list; only allAccounts widens it.
        const keep = current.google === true && allAccounts !== true
        return { google: true, googleAccounts: keep ? current.googleAccounts : undefined }
      })
      // Settings confirms this before turning Google on; the CLI prints it.
      const warning = on ? googleWhoCanAskWarning(bot.name, botOtherAskers(bot)) : null
      return {
        bot: {
          id: bot.id,
          name: bot.name,
          google: bot.google === true,
          ...(bot.google === true && bot.googleAccounts ? { accounts: bot.googleAccounts } : {})
        },
        ...(warning ? { warning } : {})
      }
    }
  }),
  defineMethod({
    name: 'google.bot.connected',
    permission: 'workspace',
    params: GoogleBotConnectedParams,
    handler: async ({ botToken, botId, account, sessionId }, ctx) => {
      refuseGoogleSettingsFromBot(botToken, ctx)
      // The card runs in the owner's Orca; an agent's CLI never answers for it.
      if (!isOwnerRpcCaller(ctx.caller)) {
        throw new InvalidArgumentError(GOOGLE_OWNER_ONLY)
      }
      ctx.runtime.bots.assertEnabled()
      // Nothing reaches the bot before tellBotCardAnswer, so a failure here is a refusal: the card can
      // be pressed again.
      let line: string
      try {
        const connect = await resolveGoogleConnect()
        if (!connect) {
          throw new InvalidArgumentError(GOOGLE_UNAVAILABLE)
        }
        if (!(await connect.accounts()).some((entry) => entry.email === account)) {
          throw new InvalidArgumentError(`${account} isn't connected on this computer.`)
        }
        // Read now, not at the click: the sign-in can take minutes.
        line = googleConnectedLine(account, await connect.defaultAccount())
      } catch (error) {
        if (error instanceof InvalidArgumentError) {
          throw error
        }
        console.warn('[google] Connected card answer not sent:', error)
        return { sent: false }
      }
      return tellBotCardAnswer(ctx.runtime, botId, sessionId, line)
    }
  })
] as const
