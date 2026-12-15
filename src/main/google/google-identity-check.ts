import type { ProviderCheckOutcome } from '../../shared/rpc-contract/provider-check-params'
import { orcaCallbackOutcome } from '../orca-profiles/cloud-auth/profile-cloud-callback-page'
import { serveHeldLoopbackCallback } from '../orca-profiles/cloud-auth/loopback-callback'
import { createOrcaCloudPkceSecrets } from '../orca-profiles/cloud-auth/profile-cloud-pkce'
import type { ProviderBrowserCheck } from '../runtime/provider-browser-check'
import {
  GOOGLE_SIGN_IN_TTL_MS,
  googleAuthorizationUrl,
  type GoogleSignInDeps
} from './google-sign-in-run'
import {
  GOOGLE_CALLBACK_PATH,
  GOOGLE_RETURN_HOLD,
  googleRedirectUri,
  isGoogleReturnFor
} from './google-sign-in-return'
import { accountFromIdToken, exchangeGoogleCode } from './google-token-endpoint'

const EXPIRED = 'The Google check expired.'
const IDENTITY_SCOPES = ['openid', 'email']
const returnedScopes = new Set([
  ...IDENTITY_SCOPES,
  'https://www.googleapis.com/auth/userinfo.email'
])

export async function verifyGoogleIdentity(
  deps: GoogleSignInDeps,
  account: string,
  check: ProviderBrowserCheck
): Promise<ProviderCheckOutcome> {
  const client = await deps.client()
  if (!client) {
    return 'failed'
  }
  const pkce = createOrcaCloudPkceSecrets()
  let redirectUri = ''
  const completed = await serveHeldLoopbackCallback({
    path: GOOGLE_CALLBACK_PATH,
    timeoutMs: GOOGLE_SIGN_IN_TTL_MS,
    signal: check.signal,
    hold: GOOGLE_RETURN_HOLD,
    errors: {
      timeout: EXPIRED,
      cancelled: 'Check stopped.',
      unavailable: 'Callback unavailable.',
      failed: 'Check failed.'
    },
    read: (url) => {
      const code = url.searchParams.get('code')
      const error = url.searchParams.get('error')
      return isGoogleReturnFor(url, pkce.state) && Boolean(code) !== Boolean(error)
        ? { kind: 'accept', value: { code, error } }
        : { kind: 'stray', message: 'This is not the return for the active Google check.' }
    },
    onListening: async (port) => {
      redirectUri = googleRedirectUri(port)
      await check.open(
        googleAuthorizationUrl(client, {
          redirectUri,
          state: pkce.state,
          codeChallenge: pkce.codeChallenge,
          loginHint: account,
          choices: [],
          existingScopes: IDENTITY_SCOPES,
          verifyIdentity: true
        })
      )
    }
  }).catch((error: unknown) =>
    error instanceof Error && error.message === EXPIRED ? 'expired' : 'failed'
  )
  if (typeof completed === 'string') {
    return completed
  }
  let outcome: ProviderCheckOutcome = 'failed'
  try {
    const { code, error } = completed.value
    if (error === 'access_denied') {
      outcome = 'denied'
    } else if (code) {
      const current = await deps.client()
      if (
        current?.clientId !== client.clientId ||
        current.clientSecret !== client.clientSecret ||
        current.savedAt !== client.savedAt
      ) {
        return 'failed'
      }
      const tokens = await exchangeGoogleCode(
        deps.http,
        client,
        {
          code,
          codeVerifier: pkce.codeVerifier,
          redirectUri
        },
        check.signal
      )
      const identity = accountFromIdToken(tokens.idToken, true)
      if (
        identity?.email === account.toLowerCase() &&
        !tokens.refreshToken &&
        tokens.scope?.split(/\s+/).every((scope) => returnedScopes.has(scope))
      ) {
        outcome = 'verified'
      }
    }
  } finally {
    completed.answer(
      orcaCallbackOutcome({
        ok: outcome === 'verified',
        heading:
          outcome === 'verified' ? 'Google account verified' : 'Google check did not succeed',
        line: 'This check did not connect or change a Google account.'
      })
    )
  }
  return outcome
}
