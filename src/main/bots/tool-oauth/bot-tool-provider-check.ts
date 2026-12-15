import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { ProviderCheckOutcome } from '../../../shared/rpc-contract/provider-check-params'
import { orcaCallbackOutcome } from '../../orca-profiles/cloud-auth/profile-cloud-callback-page'
import { serveLoopbackCallback } from '../../orca-profiles/cloud-auth/loopback-callback'
import type { ProviderBrowserCheck } from '../../runtime/provider-browser-check'
import { readBotToolCredentialsReader } from '../bot-tool-credentials-async'
import { hasInlineHeaders, readBotToolsDocument } from '../bot-tools-snapshot'
import type { BotToolServer } from '../../../shared/bot-tools'
import { discoverBotToolAuth } from './bot-tool-oauth-discovery'
import { ATTEMPT_TTL_MS, discoveryOptions, extra, type BotToolOAuthKey } from './bot-tool-oauth'

const CALLBACK_PATH = '/callback'
const EXPIRED = 'The provider check expired.'

type ToolCheckTarget = BotToolOAuthKey & { url: string }

export function providerCheckToolTarget(
  folder: string,
  server?: BotToolServer
): ToolCheckTarget | null {
  return server && 'url' in server && server.credential && !hasInlineHeaders(server)
    ? { folder, credentialId: server.credential, url: server.url }
    : null
}

export async function ownToolProviderCheckTarget(
  folder: string,
  name: string
): Promise<ToolCheckTarget | null> {
  const { servers } = await readBotToolsDocument(folder)
  return providerCheckToolTarget(
    folder,
    servers.find((server) => server.name === name)
  )
}

export async function checkBotToolProvider(
  resolveKey: () => Promise<ToolCheckTarget | null>,
  check: ProviderBrowserCheck
): Promise<ProviderCheckOutcome> {
  const key = await resolveKey()
  if (!key) {
    return 'failed'
  }
  const load = async () => (await readBotToolCredentialsReader(key.folder)).oauth(key.credentialId)
  const entry = await load()
  const stored = entry?.record
  if (
    entry?.url !== key.url ||
    !stored?.client ||
    !stored.issuer ||
    !stored.redirectUri ||
    !stored.scope
  ) {
    return 'failed'
  }
  const callback = new URL(stored.redirectUri)
  const port = Number(callback.port)
  if (!port || callback.href !== `http://127.0.0.1:${port}${CALLBACK_PATH}`) {
    return 'failed'
  }
  check.beforeEffect()
  const need = await discoverBotToolAuth(entry.url, discoveryOptions(check.signal))
  if (need.kind !== 'oauth' || need.issuer !== stored.issuer || need.resource !== stored.resource) {
    return 'failed'
  }
  const requested = stored.scope.split(/\s+/)
  const scope = (stored.tokens?.scope?.split(/\s+/) ?? requested).filter(
    (name) => name && name !== 'offline_access' && requested.includes(name)
  )
  if (
    !scope.length ||
    (need.scope && need.scope.split(/\s+/).some((name) => !scope.includes(name)))
  ) {
    return 'failed'
  }
  const { startAuthorization } = await import('@modelcontextprotocol/sdk/client/auth.js')
  const state = randomBytes(32).toString('base64url')
  const { authorizationUrl } = await startAuthorization(need.issuer, {
    metadata: need.metadata,
    clientInformation: stored.client,
    redirectUrl: callback,
    state,
    resource: need.resource,
    scope: scope.join(' ')
  })
  if (
    authorizationUrl.protocol !== 'https:' ||
    authorizationUrl.origin !== new URL(need.issuer).origin ||
    authorizationUrl.username ||
    authorizationUrl.password
  ) {
    return 'failed'
  }
  const unchanged = async (): Promise<boolean> => {
    const next = await resolveKey()
    return (
      next?.folder === key.folder &&
      next.credentialId === key.credentialId &&
      next.url === key.url &&
      (await load())?.revision === entry.revision
    )
  }
  const issuerRequired =
    extra(need.metadata).authorization_response_iss_parameter_supported === true
  let outcome: ProviderCheckOutcome = 'failed'
  try {
    outcome = await serveLoopbackCallback({
      path: CALLBACK_PATH,
      port,
      timeoutMs: ATTEMPT_TTL_MS,
      signal: check.signal,
      errors: {
        timeout: EXPIRED,
        cancelled: 'Check stopped.',
        unavailable: 'Callback unavailable.',
        failed: 'Check failed.'
      },
      onListening: async () => {
        if (!(await unchanged())) {
          throw new Error('The configured tool changed.')
        }
        await check.open(authorizationUrl.href)
      },
      read: (url) => {
        const params = url.searchParams
        const got = Buffer.from(params.get('state') ?? '')
        const want = Buffer.from(state)
        const code = params.get('code')
        const error = params.get('error')
        if (
          new Set(params.keys()).size !== [...params.keys()].length ||
          got.length !== want.length ||
          !timingSafeEqual(got, want) ||
          Boolean(code) === Boolean(error)
        ) {
          return { kind: 'stray', message: 'This is not the return for the active provider check.' }
        }
        const issuer = params.get('iss')
        const value = (issuer ? issuer !== stored.issuer : issuerRequired)
          ? 'failed'
          : error === 'access_denied'
            ? 'denied'
            : error
              ? 'failed'
              : 'returned'
        return { kind: 'accept', value }
      },
      successPage: orcaCallbackOutcome({
        ok: null,
        heading: 'Provider check ended',
        line: 'Return to Orca for the result. This check did not connect the tool.'
      })
    })
  } catch (error) {
    return error instanceof Error && error.message === EXPIRED ? 'expired' : 'failed'
  }
  return (await unchanged()) ? outcome : 'failed'
}
