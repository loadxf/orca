import { describe, expect, it } from 'vitest'
import type { AgentJournalItemBody } from '../../../shared/agent-session/journal/agent-session-journal-types'
import { BotCreateOfferRequest } from '../../../shared/rpc-contract/bots-params'
import {
  botCreateOfferBody,
  botCreateOfferOf,
  proposalCreateParams
} from '../../../shared/bots/bot-proposal'
import {
  BOT_CREATE_OFFER_COPY,
  botCreateOfferAgent
} from '../../../shared/bots/bot-create-offer-view'
import { storedItemBody } from './durable-rows/journal-storage-schema'

// The body as it comes back from the journal's storage, which keeps only the keys it declares.
const stored = (body: AgentJournalItemBody): AgentJournalItemBody =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the storage schema parses exactly the journal body shape.
  storedItemBody.parse(JSON.parse(JSON.stringify(body))) as AgentJournalItemBody

const offer = (agent?: 'claude' | 'grok') => ({
  botId: 'proposer',
  offerId: 'offer-1',
  proposal: { name: 'Design critic', purpose: 'Reviews designs.', ...(agent ? { agent } : {}) },
  offeredAt: 1
})
const say = (id: keyof typeof BOT_CREATE_OFFER_COPY, values?: Record<string, unknown>) =>
  BOT_CREATE_OFFER_COPY[id].replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(values?.[key]))
const label = (agent: string) => agent.toUpperCase()

describe('a card that names its agent', () => {
  it('reaches Create as that agent, and builds that read only the old key show the line instead', () => {
    const body = botCreateOfferBody(offer('claude'), 'Builder')
    // A released build reads `botCreateOffer` only; it would drop the agent and make a Codex bot.
    expect('botCreateOffer' in body).toBe(false)
    expect(body.text).toBe(
      'Builder suggests a new bot, Design critic: Reviews designs. It would run on Claude. Open this chat in an updated Orca client to review the offer.'
    )
    const read = botCreateOfferOf(stored(body))
    expect(read?.proposal.agent).toBe('claude')
    const runs = botCreateOfferAgent(read!.proposal, { kind: 'ready' }, label, say)
    expect(
      proposalCreateParams(read!.proposal, runs!.agent, { templatePackages: true }).agent
    ).toBe('claude')
  })

  it('is never swapped for another agent when the computer can’t run it', () => {
    const runs = botCreateOfferAgent(
      offer('grok').proposal,
      { kind: 'unavailable', reason: 'Not installed' },
      label,
      say
    )
    expect(runs).toMatchObject({ agent: 'grok', create: 'unavailable', label: 'Asks for GROK' })
    expect(runs.warning).toContain('Edit to use Claude Code')
    expect(botCreateOfferAgent(offer('grok').proposal, { kind: 'ready' }, label, say).create).toBe(
      'unavailable'
    )
  })

  it('is refused by the host when it names no bot agent', () => {
    const request = { callerSessionId: 's', name: 'Design critic', purpose: 'Reviews designs.' }
    expect(BotCreateOfferRequest.safeParse({ ...request, agent: 'claude' }).success).toBe(true)
    expect(BotCreateOfferRequest.safeParse({ ...request, agent: 'not-an-agent' }).success).toBe(
      false
    )
  })

  it('naming an agent this build can’t draw falls back to the line, never a card on another agent', () => {
    const newer = Object.assign(botCreateOfferBody(offer('claude'), 'Builder'), {
      botCreateOfferWithAgent: { ...offer(), proposal: { ...offer().proposal, agent: 'future' } }
    })
    expect(botCreateOfferOf(newer)).toBeNull()
  })
})

describe('a card that names no agent', () => {
  it('reads old cards and offers Claude Code only when the host can run it', () => {
    const body = botCreateOfferBody(offer(), 'Builder')
    expect(Object.keys(body)).toContain('botCreateOffer')
    const read = botCreateOfferOf(stored(body))
    for (const check of [
      { kind: 'checking' },
      { kind: 'unavailable', reason: 'Not installed' },
      { kind: 'ready' }
    ] as const) {
      expect(botCreateOfferAgent(read!.proposal, check, label, say)).toMatchObject({
        agent: 'claude',
        create: check.kind
      })
    }
  })
})
