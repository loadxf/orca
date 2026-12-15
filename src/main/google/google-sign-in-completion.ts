import type { GoogleSignInPrompt } from '../../shared/google/google-connect-types'
import {
  googleChoices,
  grantedGoogleChoices,
  type GoogleServiceChoice
} from '../../shared/google/google-scopes'
import type { CallerOwnedSignInChannel } from '../runtime/caller-owned-sign-in-contract'
import {
  readGoogleAccount,
  saveGoogleAccount,
  type GoogleAccountRecord
} from './google-credential-store'
import { checkGoogleServices } from './google-readiness'
import { exchangeFailureCategory, signInFailure } from './google-sign-in-failures'
import type { GoogleSignInClient, GoogleSignInDeps } from './google-sign-in-run'
import { accountFromIdToken, exchangeGoogleCode } from './google-token-endpoint'

export async function finishGoogleSignIn(
  deps: GoogleSignInDeps,
  client: GoogleSignInClient,
  asked: readonly GoogleServiceChoice[],
  args: {
    code: string
    codeVerifier: string
    redirectUri: string
    signal: AbortSignal
    stopped: CallerOwnedSignInChannel<GoogleSignInPrompt, string>['stopped']
    pinnedAccount?: GoogleAccountRecord
  }
): Promise<GoogleAccountRecord> {
  const tokens = await exchangeGoogleCode(deps.http, client, args, args.signal).catch(
    (error: unknown) => {
      // A cancel aborts the request too; it is not a failure to explain.
      if (args.stopped() === 'cancelled') {
        throw error
      }
      throw signInFailure(
        'token exchange',
        args.stopped() === 'silent' ? 'owner_silent' : exchangeFailureCategory(error)
      )
    }
  )
  const account = accountFromIdToken(tokens.idToken)
  if (!account) {
    throw signInFailure('account', 'no_account')
  }
  if (!tokens.refreshToken) {
    throw signInFailure('account', 'no_refresh_token')
  }
  const grantedScopes = tokens.scope?.split(' ') ?? []
  const pinned = args.pinnedAccount
  if (
    pinned &&
    (account.email.toLowerCase() !== pinned.email.toLowerCase() ||
      account.sub !== pinned.sub ||
      grantedScopes.some((scope) => !pinned.grantedScopes.includes(scope)))
  ) {
    throw new Error('Google did not return the previously connected account and permissions.')
  }
  const now = deps.now()
  // A reconnect keeps what was picked before, whichever account the browser signed in to.
  const choices = googleChoices([
    ...asked,
    ...((await readGoogleAccount(account.email))?.choices ?? []),
    ...grantedGoogleChoices(grantedScopes)
  ])
  const services = await checkGoogleServices({
    http: deps.http,
    accessToken: tokens.accessToken,
    grantedScopes,
    choices,
    ...(client.projectId ? { projectId: client.projectId } : {})
  })
  const record: GoogleAccountRecord = {
    email: account.email,
    sub: account.sub,
    client: { clientId: client.clientId, clientSecret: client.clientSecret },
    ...(client.projectId ? { projectId: client.projectId } : {}),
    refreshToken: tokens.refreshToken,
    accessToken: tokens.accessToken,
    expiresAt: now + tokens.expiresIn * 1000,
    grantedScopes,
    choices,
    status: 'connected',
    services,
    checkedAt: now,
    connectedAt: now
  }
  await saveGoogleAccount(
    record,
    undefined,
    pinned &&
      ((current) => {
        if (
          !current ||
          current.sub !== pinned.sub ||
          current.client.clientId !== pinned.client.clientId ||
          current.client.clientSecret !== pinned.client.clientSecret ||
          current.connectedAt !== pinned.connectedAt ||
          current.refreshToken !== pinned.refreshToken
        ) {
          throw new Error('The connected Google account changed during verification.')
        }
      })
  ).catch(() => {
    throw signInFailure('save', 'save_failed')
  })
  return record
}
