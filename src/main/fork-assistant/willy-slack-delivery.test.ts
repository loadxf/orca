import { describe, expect, it, vi } from 'vitest'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { ConnectorCloud } from '../connector-cloud/connector-cloud'
import { fakeMachine } from '../connector-cloud/fake-connector-seam.test-fixture'
import { testState } from '../persistence/persistence-test-harness'
import { deferred } from '../runtime/rpc/methods/orchestration/worker/release/worker-release.test-fixture'
import { FOREMAN, WILLY, runtime } from './assistant-owner-chat-rpc.test-fixture'
import { readAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import {
  assistant,
  comment,
  ownerChat,
  recipient,
  scenario
} from './willy-owner-delivery.test-fixture'
import { localCall } from './willy-owner-rpc-ingress.test-fixture'

const expectedSender = { accountId: 'synthetic-account', appId: 'AFIXTURE' }
const ref = 'slack:TFIXTURE:CFIXTURE'
const text = 'A private fixture message'

function connector() {
  const posts: unknown[] = []
  const fake = {
    posts,
    account: expectedSender.accountId,
    mint: async () => {},
    refusal: false
  }
  const cloud = new ConnectorCloud({
    userDataPath: testState.dir,
    origin: 'https://connector.example.test',
    machine: fakeMachine(() => null),
    account: () => fake.account,
    isFenced: () => false,
    mintFor: () => async () => {
      await fake.mint()
      return {
        ok: true,
        value: { connectorToken: 'fixture-connector-token', expiresAt: Date.UTC(2099, 0, 1) }
      }
    },
    fetchImpl: async (url, init) => {
      expect(String(url)).toBe('https://connector.example.test/v1/connector/actions')
      posts.push(JSON.parse(String(init?.body)))
      return Response.json(
        fake.refusal
          ? { ok: false, refusal: 'channel_denied', message: 'fixture-provider-denial' }
          : { ok: true, result: {} }
      )
    }
  })
  vi.spyOn(cloud, 'cloudFeatures').mockReturnValue(new Set(['actions']))
  vi.spyOn(runtime, 'getConnectorCloud').mockReturnValue(cloud)
  return fake
}

function connectBot(botId: string) {
  vi.mocked(runtime.bots.list).mockReturnValue(
    runtime.bots
      .list()
      .map((bot) =>
        bot.id === botId
          ? { ...bot, slack: { appId: expectedSender.appId, teamId: 'TFIXTURE' } }
          : bot
      )
  )
}

describe.skipIf(process.platform !== 'win32')('verified Slack posts', () => {
  it('posts from the calling bot and preserves downstream Slack denial', async () => {
    const { rig } = await scenario()
    try {
      connectBot(assistant.id)
      const fake = connector()
      fake.refusal = true
      await ownerChat(rig)
      const result = await localCall('connector.act', {
        sessionId: WILLY,
        verb: 'post',
        expectedSender,
        ref,
        args: { text, postId: 'fixture-post-id' }
      })
      expect(result, JSON.stringify(result)).toMatchObject({
        ok: true,
        result: { ok: false, refusal: 'channel_denied' }
      })
      expect(fake.posts).toMatchObject([{ botId: assistant.id, ref, verb: 'post', args: { text } }])
      expect(readAsks()).toHaveLength(0)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({ command: 'connector.act', actor: assistant.id, result: 'failed' })
      )
      expect(JSON.stringify(readWillyAudit())).not.toContain(text)
    } finally {
      await rig.dispose()
    }
  })

  it('delivers an exact recipient post only once', async () => {
    const { rig, delivered } = await scenario()
    try {
      connectBot(recipient.id)
      const fake = connector()
      const input = await comment()
      await delivered(WILLY, input.mailbox)
      expect(
        await localCall('orchestration.send', {
          from: formatOrcaSessionAddress(WILLY),
          to: 'bot:Foreman',
          chat: FOREMAN,
          type: 'handoff',
          subject: 'Post one exact Slack message',
          delegation: [{ action: 'slack.post', args: { expectedSender, ref, text } }]
        })
      ).toMatchObject({ ok: true })
      await delivered(FOREMAN, formatOrcaSessionAddress(FOREMAN))
      const params = {
        sessionId: FOREMAN,
        verb: 'post',
        expectedSender,
        ref,
        args: { text, postId: 'fixture-post-id' }
      }
      expect(
        await localCall('connector.act', { ...params, ref: 'slack:TFIXTURE:COTHER' }, FOREMAN)
      ).toMatchObject({ ok: false })
      expect(
        await localCall(
          'connector.act',
          { ...params, args: { ...params.args, text: 'different' } },
          FOREMAN
        )
      ).toMatchObject({ ok: false })
      const result = await localCall('connector.act', params, FOREMAN)
      expect(result, JSON.stringify(result)).toMatchObject({ ok: true, result: { ok: true } })
      expect(await localCall('connector.act', params, FOREMAN)).toMatchObject({ ok: false })
      expect(fake.posts).toMatchObject([{ botId: recipient.id, ref, args: { text } }])
      expect(readAsks()).toHaveLength(0)
      expect(readWillyAudit()).toContainEqual(
        expect.objectContaining({
          command: 'connector.act',
          actor: recipient.id,
          grantId: expect.any(String),
          result: 'succeeded'
        })
      )
    } finally {
      await rig.dispose()
    }
  })

  it('refuses an account switch while the connector credential was being obtained', async () => {
    const { rig } = await scenario()
    const waiting = deferred<void>()
    const release = deferred<void>()
    try {
      connectBot(assistant.id)
      const fake = connector()
      fake.mint = async () => {
        waiting.resolve()
        await release.promise
      }
      await ownerChat(rig)
      const pending = localCall('connector.act', {
        sessionId: WILLY,
        verb: 'post',
        expectedSender,
        ref,
        args: { text, postId: 'fixture-post-id' }
      })
      expect(await Promise.race([pending, waiting.promise.then(() => 'minting')])).toBe('minting')
      fake.account = 'switched-account'
      release.resolve()
      expect(await pending).toMatchObject({ ok: false })
      expect(fake.posts).toHaveLength(0)
    } finally {
      release.resolve()
      await rig.dispose()
    }
  })
})
