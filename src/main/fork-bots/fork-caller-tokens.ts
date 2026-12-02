// Fork caller tokens: one secret per bot chat session (and per agent a bot chat starts), naming the
// bot and the chat. Unlike the tool relay's token, which is one per bot, a call carrying one proves
// which chat made it. Held in memory for this run of Orca; a relaunched chat is given a new one.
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
}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

class ForkCallerTokens {
  private readonly grants = new Map<string, ForkCallerGrant>()
  private readonly tokenOfSession = new Map<string, string>()

  /** The session's token, minted once per run; minting again for the same session returns it. */
  mint(grant: ForkCallerGrant): string {
    const existing = this.tokenOfSession.get(grant.sessionId)
    if (existing && this.grants.get(hashToken(existing))?.botId === grant.botId) {
      return existing
    }
    const token = randomBytes(32).toString('base64url')
    this.tokenOfSession.set(grant.sessionId, token)
    this.grants.set(hashToken(token), { ...grant })
    return token
  }

  resolve(token: string | undefined): ForkCallerGrant | null {
    return token ? (this.grants.get(hashToken(token)) ?? null) : null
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
