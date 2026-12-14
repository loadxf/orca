import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import type { AgentJournalItemBody } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { botCreateOfferOf } from '../../../../shared/bots/bot-proposal'
import type { BotCreateParams } from '../../../../shared/rpc-contract/bots-params'
import { setForkCaller } from '../../../fork-bots/fork-caller'
import { assertForkBotChatLaunchFenceable } from '../../../fork-bots/fork-fenceable-agents'
import { readBotMemorySharing, setBotMemorySharing } from '../../../fork-bots/fork-memory-sharing'
import {
  ForkStore,
  forkStoreFile,
  flushActiveForkStore,
  getActiveForkStore,
  loadActiveForkStore
} from '../../../fork-store/fork-store'
import { getOrcaProfileDirectory } from '../../../orca-profiles/profile-storage-paths'
import {
  closeTestStores,
  createStore,
  testState
} from '../../../persistence/persistence-test-harness'
import { OrcaRuntimeService } from '../../orca-runtime'
import { LOCAL_CLI_RPC_CALLER } from '../callers/rpc-caller-identity'
import { RpcDispatcher } from '../dispatcher'
import { BOT_CREATE_METHOD } from './bots-create'
import { BOT_CREATE_OFFER_METHOD } from './bots-create-offer'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

const journal = vi.hoisted((): { workspaceId: string; cards: AgentJournalItemBody[] } => ({
  workspaceId: '',
  cards: []
}))

vi.mock(
  '../../../native-chat/agent-session-wire/host/structured-agent-session-registry',
  async (actual) => ({
    ...(await actual<object>()),
    getStructuredAgentSessionHost: () =>
      journal.workspaceId
        ? {
            deps: {
              store: {
                getConversation: () => ({ location: { workspaceId: journal.workspaceId } }),
                listConversations: () => []
              }
            },
            captureAgentStartDestination: async () => ({}),
            appendAgentStart: async (
              _destination: unknown,
              { body }: { body: AgentJournalItemBody }
            ) => {
              journal.cards.push(body)
            }
          }
        : null
  })
)

it('rejects an unfenceable offer before accepting it, while direct creation respects the selected agent', async () => {
  testState.dir = await mkdtemp(join(tmpdir(), 'orca-bot-offer-'))
  try {
    const store = createStore()
    await mkdir(getOrcaProfileDirectory('test'), { recursive: true })
    await loadActiveForkStore('test')
    const fork = getActiveForkStore()
    const runtime = new OrcaRuntimeService(store)
    const dispatcher = new RpcDispatcher({ runtime, methods: [BOT_CREATE_METHOD] })
    // The takeover path uses the same creation logic and starts its first turn only after handover.
    const create = (params: BotCreateParams) =>
      dispatcher.dispatch(
        {
          id: 'create',
          authToken: 'local',
          method: 'bots.create',
          params: { ...params, takingOver: true }
        },
        { caller: { kind: 'desktop' } }
      )

    for (const agent of ['codex', 'antigravity', 'claude'] as const) {
      expect(await create({ name: agent, agent })).toMatchObject({
        ok: true,
        result: { bot: { agent } }
      })
    }
    for (const proposing of store.getBots()) {
      journal.workspaceId = folderWorkspaceKey(proposing.folderWorkspaceId)
      const sessionId = 'session-1'
      const context = { runtime, caller: LOCAL_CLI_RPC_CALLER }
      setForkCaller(context, { kind: 'bot', botId: proposing.id, sessionId, agent: false })
      const propose = (agent?: 'codex' | 'antigravity') =>
        BOT_CREATE_OFFER_METHOD.handler(
          { callerSessionId: sessionId, name: 'Offered', purpose: 'Review work.', agent },
          context
        )
      const before = journal.cards.length
      await expect(propose('codex')).rejects.toThrow('Bot offers require Claude Code')
      await expect(propose('antigravity')).rejects.toThrow('Bot offers require Claude Code')
      expect(journal.cards).toHaveLength(before)
      await expect(propose()).resolves.toMatchObject({
        offered: true,
        message: expect.stringContaining('on Claude Code')
      })
      expect(journal.cards[before]).toHaveProperty('botCreateOfferWithAgent')
      expect(botCreateOfferOf(journal.cards[before])).toMatchObject({
        botId: proposing.id,
        proposal: { agent: 'claude' }
      })
    }
    journal.workspaceId = ''
    const [proposer] = store.getBots()
    expect(proposer.agent).toBe('codex')
    const owner = { botId: proposer.id, agent: false }
    expect(() => assertForkBotChatLaunchFenceable(owner, 'codex', false)).not.toThrow()
    setBotMemorySharing(
      fork,
      store,
      { kind: 'owner' },
      { botId: proposer.id, mode: 'none', bots: [], projects: [] }
    )
    expect(() => assertForkBotChatLaunchFenceable(owner, 'codex', false)).toThrow(
      'fork_agent_not_fenceable'
    )

    const fromOffer = { botId: proposer.id, offerId: 'offer' }
    for (const agent of ['codex', 'antigravity'] as const) {
      expect(await create({ name: 'Offered', fromOffer, agent })).toMatchObject({
        ok: false,
        error: { code: 'invalid_argument' }
      })
    }
    expect(
      await create({
        name: 'Offered',
        fromOffer,
        fromShare: { reviewId: '4cdc749b-ef6c-405c-9079-66b804a778d3', toolIds: [] }
      })
    ).toMatchObject({
      ok: false,
      error: { code: 'invalid_argument' }
    })
    const failedWrite = vi
      .spyOn(fork, 'flush')
      .mockRejectedValueOnce(new Error('test policy write failure'))
    try {
      expect(await create({ name: 'Offered', fromOffer, agent: 'claude' })).toMatchObject({
        ok: false
      })
    } finally {
      failedWrite.mockRestore()
    }
    expect(store.getBots().map(({ name }) => name)).toEqual(['codex', 'antigravity', 'claude'])
    expect(store.getBots()[0].acceptedOffers).toBeUndefined()
    expect(store.getFolderWorkspaces()).toHaveLength(3)

    expect(await create({ name: 'Offered', fromOffer, agent: 'claude' })).toMatchObject({
      ok: true,
      result: { bot: { agent: 'claude' } }
    })
    const offered = store.getBots().find(({ name }) => name === 'Offered')!
    expect(readBotMemorySharing(await ForkStore.load(forkStoreFile('test')), offered.id).mode).toBe(
      'none'
    )
    expect(() =>
      assertForkBotChatLaunchFenceable({ botId: offered.id, agent: false }, 'claude', false)
    ).not.toThrow()
    setBotMemorySharing(
      fork,
      store,
      { kind: 'owner' },
      { botId: offered.id, mode: 'all', bots: [], projects: [] }
    )
    expect(await create({ name: 'Offered', fromOffer, agent: 'codex' })).toMatchObject({
      ok: true,
      result: { bot: { id: offered.id, agent: 'claude' } }
    })
    expect(readBotMemorySharing(fork, offered.id).mode).toBe('all')
    expect(
      await create({ name: 'Defaulted', fromOffer: { ...fromOffer, offerId: 'default' } })
    ).toMatchObject({
      ok: true,
      result: { bot: { agent: 'claude' } }
    })
  } finally {
    await flushActiveForkStore()
    await closeTestStores()
    await rm(testState.dir, { recursive: true, force: true })
  }
})
