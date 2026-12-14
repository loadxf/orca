// A secret names one bot chat or the worker it started. An isolated assistant acquisition gets
// its own secret, so an earlier process cannot act for a later input.
import { createHash, randomBytes } from 'node:crypto'
import { FORK_CALLER_TOKEN_ENV } from '../../shared/fork-bots/fork-caller-token-env'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import type { ForkCaller } from './fork-caller'

export type ForkCallerGrant = {
  botId: string
  /** The chat session the token was minted for. */
  sessionId: string
  /** Minted for an agent the bot's chat started, not the bot's own chat. */
  agent: boolean
  /** Present only on a credential sealed for a particular provider acquisition. */
  launchFence?: number
}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')
const PROVIDER_TOKEN_PREFIX = 'orca-provider.'

class ForkCallerTokens {
  private readonly grants = new Map<string, ForkCallerGrant>()
  private readonly tokenOfSession = new Map<string, string>()
  private readonly providerLaunches = new Map<
    string,
    { fence: number; spawnToken: string; spawned: boolean }
  >()
  private readonly replacedLegacyTokens = new Set<string>()

  /** The session's token, minted once per run; minting again for the same session returns it. */
  mint(grant: ForkCallerGrant): string {
    const existing = this.tokenOfSession.get(grant.sessionId)
    if (existing && this.grants.get(hashToken(existing))?.botId === grant.botId) {
      return existing
    }
    const token = `${grant.launchFence === undefined ? '' : PROVIDER_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`
    this.tokenOfSession.set(grant.sessionId, token)
    this.grants.set(hashToken(token), { ...grant })
    return token
  }

  resolve(token: string | undefined): ForkCallerGrant | null {
    return token ? (this.grants.get(hashToken(token)) ?? null) : null
  }

  isProviderCredential(token: string | undefined): boolean {
    return (
      !!token &&
      (token.startsWith(PROVIDER_TOKEN_PREFIX) || this.replacedLegacyTokens.has(hashToken(token)))
    )
  }

  bindProviderLaunch(
    sessionId: string,
    fence: number,
    spawnToken: string,
    awaitsSpawn = false
  ): void {
    const current = this.providerLaunches.get(sessionId)
    if (current?.fence === fence && current.spawnToken === spawnToken) {
      return
    }
    const replaced = this.tokenOfSession.get(sessionId)
    const grant = this.resolve(replaced)
    if (replaced && grant) {
      if (grant.launchFence === undefined) {
        this.replacedLegacyTokens.add(hashToken(replaced))
      }
      this.revokeSession(sessionId)
      this.mint({ ...grant, launchFence: fence })
      this.providerLaunches.set(sessionId, { fence, spawnToken, spawned: !awaitsSpawn })
    }
  }

  confirmProviderSpawn(
    sessionId: string,
    fence: number,
    spawnToken: string,
    token: string | undefined
  ): void {
    const launch = this.providerLaunches.get(sessionId)
    if (
      launch?.fence === fence &&
      launch.spawnToken === spawnToken &&
      token &&
      token === this.tokenOfSession.get(sessionId)
    ) {
      launch.spawned = true
    }
  }

  provesProviderLaunch(sessionId: string, fence: number, spawnToken: string): boolean {
    const launch = this.providerLaunches.get(sessionId)
    return launch?.spawned === true && launch.fence === fence && launch.spawnToken === spawnToken
  }

  hasProviderLaunch(sessionId: string): boolean {
    return this.providerLaunches.has(sessionId)
  }

  /** The env a session's child gets: its token when one was minted for it. */
  envFor(sessionId: string): Record<string, string> {
    const token = this.tokenOfSession.get(sessionId)
    return token ? { [FORK_CALLER_TOKEN_ENV]: token } : {}
  }

  private readonly botOfDispatch = new Map<string, string>()

  /** A worker start: its worker carries the starter's bot only when the start itself proved that bot
   *  with a token minted for the Dispatch's creator chat. A session id the caller names proves nothing. */
  noteDispatch(
    dispatchId: string,
    creatorSessionId: string | null | undefined,
    starter: ForkCaller | undefined
  ): void {
    if (starter?.kind !== 'bot' || !creatorSessionId) {
      return
    }
    const chatOf = createChatOrcaSessionIdResolver()
    if (chatOf(starter.sessionId) === chatOf(creatorSessionId)) {
      this.botOfDispatch.set(dispatchId, starter.botId)
    }
  }

  /** The worker's chat session, before it launches: it gets its creator's bot, marked as an agent.
   *  Returns that grant, for the caller to keep across restarts (fork-session-grants.ts). */
  mintForDispatchWorker(dispatchId: string, sessionId: string): ForkCallerGrant | null {
    const botId = this.botOfDispatch.get(dispatchId)
    if (!botId) {
      return null
    }
    this.botOfDispatch.delete(dispatchId)
    const grant = { botId, sessionId, agent: true }
    this.mint(grant)
    return grant
  }

  /** The session's token stops working and is forgotten (its chat stopped); a relaunch mints anew. */
  revokeSession(sessionId: string): void {
    this.providerLaunches.delete(sessionId)
    const token = this.tokenOfSession.get(sessionId)
    if (token) {
      this.grants.delete(hashToken(token))
      this.tokenOfSession.delete(sessionId)
    }
  }

  /** Every token minted for the bot stops working (the bot was deleted). */
  revokeBot(botId: string): void {
    for (const [hash, grant] of this.grants) {
      if (grant.botId === botId) {
        this.grants.delete(hash)
        this.tokenOfSession.delete(grant.sessionId)
        this.providerLaunches.delete(grant.sessionId)
      }
    }
    for (const [dispatchId, owner] of this.botOfDispatch) {
      if (owner === botId) {
        this.botOfDispatch.delete(dispatchId)
      }
    }
  }
}

export const forkCallerTokens = new ForkCallerTokens()
